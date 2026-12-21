import { query, withReadOnlyTransaction } from './db.js';
import { safeUpsertBalanceSnapshot } from './balance-snapshot.js';
import { repairUserExpenseSeries } from './repair-expense-series.js';
import { fetchExpenseSplitBundleForUser } from './expense-splits.js';
import { fetchNotificationsForUser } from './user-notifications.js';
import { fetchCofrinhoBundle, fetchCofrinhoBundleReadOnly } from './cofrinho-allocation.js';
import {
    fetchCofrinhoTripPayloadOutflows,
    fetchCofrinhoTripPayloadOutflowsReadOnly
} from './cofrinho-trip-outflows.js';
import {
    ensureHouseholdForUser,
    expensesOnHouseholdAccountsSql,
    gainsOnHouseholdAccountsSql,
    fetchHouseholdMembers,
    fetchHouseholdMembersReadOnly,
    fetchHouseholdSummary,
    fetchHouseholdSummaryReadOnly,
    queryAccountsForUser,
    queryAccountsForUserReadOnly,
    attachComputedCashBalances
} from './household.js';
import { fetchUserLifeTasks } from './life-tasks.js';
import { fetchUserLifeProjects } from './life-projects.js';
import { fetchUserLifeProjectTags } from './life-project-tags.js';
import { fetchUserLifeTaskCategories } from './life-task-categories.js';
import {
    groupExpensesByRecurrenceGroupId,
    recurrenceGroupIdsNeedingCardSubscriptionConsolidation,
    recurrenceGroupIdsNeedingScheduleRepair
} from '../motor/dinheiro/recurrence-group-maintenance-scan.js';
import {
    consolidateCardSubscriptionRecurrenceGroup,
    repairRecurrenceGroupSchedule
} from './expense-recurrence-repair.js';
import {
    normalizeCofrinhoBundleParts,
    normalizeMovement,
    normalizeUserDoc,
    userSafe
} from './finance-data-normalize.js';
import { ensureAllLinkedPlasticsForUser } from './wallet-linked-plastics.js';

const EXPENSE_SELECT = `SELECT
    e.id,
    e.revision,
    e.user_id AS "userId",
    e.account_id AS "accountId",
    e.category,
    e.subcategory,
    e.amount,
    e.description,
    e.date,
    e.created_at AS "createdAt",
    e.is_paid AS "isPaid",
    e.is_cofrinho AS "isCofrinho",
    e.installment_count AS "installmentCount",
    e.cash_out_confirmed_periods AS "cashOutConfirmedPeriods",
    e.cash_out_paid_on AS "cashOutPaidOn",
    e.recurring_monthly AS "recurringMonthly",
    e.recurrence_group_id AS "recurrenceGroupId",
    e.split_request_id AS "splitRequestId",
    e.reference_only AS "referenceOnly",
    e.is_fixed AS "isFixed",
    e.trip_id AS "tripId",
    e.trip_expense_id AS "tripExpenseId",
    e.paid_from_cofrinho AS "paidFromCofrinho",
    e.source,
    e.external_ref AS "externalRef"
 FROM expenses e
 WHERE ${expensesOnHouseholdAccountsSql(1)}`;

function financeDataTimingEnabled() {
    return (
        String(process.env.FINANCE_DATA_TIMING ?? '').trim() === '1' ||
        process.env.NODE_ENV !== 'production'
    );
}

function logFinanceDataTiming(uid, parts, totalMs) {
    if (!financeDataTimingEnabled()) return;
    console.info('finance-data-bundle', { uid, totalMs, ...parts });
}

export async function runExpenseMaintenanceBeforeRead(uid) {
    await Promise.all([
        query(
            `UPDATE expenses e
             SET recurrence_group_id = NULL
             WHERE e.user_id = $1
               AND e.recurrence_group_id IS NOT NULL
               AND COALESCE(e.installment_count, 1) >= 2
               AND NOT EXISTS (
                 SELECT 1 FROM expenses s
                 WHERE s.user_id = e.user_id
                   AND s.recurrence_group_id = e.recurrence_group_id
                   AND s.id <> e.id
               )`,
            [uid]
        ),
        query(
            `UPDATE expenses e
             SET installment_count = 1, recurring_monthly = false
             WHERE e.user_id = $1
               AND e.recurrence_group_id IS NOT NULL
               AND (e.installment_count IS DISTINCT FROM 1 OR e.recurring_monthly IS TRUE)
               AND lower(trim(e.category)) NOT LIKE 'empr%'
               AND lower(trim(COALESCE(e.subcategory, ''))) NOT LIKE 'empr%'
               AND EXISTS (
                 SELECT 1 FROM expenses s
                 WHERE s.user_id = e.user_id
                   AND s.recurrence_group_id = e.recurrence_group_id
                   AND s.id <> e.id
               )`,
            [uid]
        )
    ]);
    try {
        await repairUserExpenseSeries(uid, query);
    } catch (e) {
        console.error('repairUserExpenseSeries', uid, e);
    }
    try {
        await ensureAllLinkedPlasticsForUser(uid);
    } catch (e) {
        console.error('ensureAllLinkedPlasticsForUser', uid, e);
    }
}

async function queryUserExpenses(uid) {
    const { rows } = await query(EXPENSE_SELECT, [uid]);
    return rows;
}

/**
 * Repara só grupos que o scan em memória marca como elegíveis — evita N SELECTs em séries saudáveis.
 */
export async function repairRecurrenceGroupsIfNeeded(uid, userExpensesRaw, userAccounts) {
    const groups = groupExpensesByRecurrenceGroupId(userExpensesRaw);
    const accountById = new Map((userAccounts ?? []).map((a) => [String(a.id), a]));
    const toRepair = recurrenceGroupIdsNeedingScheduleRepair(groups);
    const toConsolidate = recurrenceGroupIdsNeedingCardSubscriptionConsolidation(groups, accountById);
    let anySeriesRepaired = false;

    for (const gid of toRepair) {
        try {
            const siblings = groups.get(gid);
            if (await repairRecurrenceGroupSchedule(uid, gid, { preloadedSiblings: siblings })) {
                anySeriesRepaired = true;
            }
        } catch (e) {
            console.error('repairRecurrenceGroupSchedule', gid, e);
        }
    }

    for (const gid of toConsolidate) {
        if (toRepair.has(gid)) continue;
        try {
            const siblings = groups.get(gid);
            const accountId = siblings?.[0]?.accountId ?? siblings?.[0]?.account_id;
            const account = accountId != null ? accountById.get(String(accountId)) : null;
            if (
                await consolidateCardSubscriptionRecurrenceGroup(uid, gid, {
                    preloadedSiblings: siblings,
                    account
                })
            ) {
                anySeriesRepaired = true;
            }
        } catch (e) {
            console.error('consolidateCardSubscriptionRecurrenceGroup', gid, e);
        }
    }

    if (!anySeriesRepaired) return userExpensesRaw;

    const refreshed = await queryUserExpenses(uid);
    await safeUpsertBalanceSnapshot(uid);
    return refreshed;
}

function emptyLifeFields() {
    return {
        userLifeTasks: [],
        userLifeTaskCategories: [],
        userLifeProjects: [],
        userLifeProjectTags: []
    };
}

async function fetchParallelUserSlices(uid, { includeLife }) {
    const lifeFetches = includeLife
        ? [
              fetchUserLifeTasks(uid).catch((e) => {
                  console.error('fetchUserLifeTasks', e);
                  return [];
              }),
              fetchUserLifeTaskCategories(uid).catch((e) => {
                  console.error('fetchUserLifeTaskCategories', e);
                  return [];
              }),
              fetchUserLifeProjects(uid).catch((e) => {
                  console.error('fetchUserLifeProjects', e);
                  return [];
              }),
              fetchUserLifeProjectTags(uid).catch((e) => {
                  console.error('fetchUserLifeProjectTags', e);
                  return [];
              })
          ]
        : [];

    return Promise.all([
        query(
            `SELECT
                id,
                email,
                name,
                password_hash AS "passwordHash",
                created_at AS "createdAt",
                currency,
                has_completed_tour AS "hasCompletedTour",
                profile_photo_url AS "profilePhotoURL",
                role,
                finance_preferences AS "financePreferences",
                finance_anchor_month AS "financeAnchorMonth",
                balance_offset AS "balanceOffset"
             FROM users
             WHERE id = $1`,
            [uid]
        ),
        queryAccountsForUser(uid),
        query(EXPENSE_SELECT, [uid]),
        query(
            `SELECT
                g.id,
                g.revision,
                g.user_id AS "userId",
                g.account_id AS "accountId",
                g.category,
                g.subcategory,
                g.amount,
                g.description,
                g.date,
                g.is_paid AS "isPaid",
                g.recurrence_group_id AS "recurrenceGroupId",
                g.related_expense_id AS "relatedExpenseId",
                g.reference_only AS "referenceOnly"
             FROM gains g
             WHERE ${gainsOnHouseholdAccountsSql(1)}`,
            [uid]
        ),
        query(
            `SELECT
                id,
                user_id AS "userId",
                company,
                notes,
                created_at AS "createdAt",
                updated_at AS "updatedAt",
                is_closed AS "isClosed",
                color_key AS "colorKey",
                initial_amount AS "initialAmount",
                last_offer_discount_percent AS "lastOfferDiscountPercent"
             FROM debts
             WHERE user_id = $1
             ORDER BY LOWER(TRIM(company)) ASC`,
            [uid]
        ),
        query(
            `SELECT
                id,
                user_id AS "userId",
                debt_id AS "debtId",
                date,
                amount,
                description,
                created_at AS "createdAt"
             FROM debt_updates
             WHERE user_id = $1`,
            [uid]
        ),
        fetchNotificationsForUser(uid).catch((e) => {
            console.error('fetchNotificationsForUser', e);
            return [];
        }),
        fetchCofrinhoBundle(uid).catch((e) => {
            console.error('fetchCofrinhoBundle', e);
            return {
                cofrinhoBuckets: [],
                cofrinhoApplications: [],
                cofrinhoBucketGoals: [],
                cofrinhoMonthlyBalances: []
            };
        }),
        fetchCofrinhoTripPayloadOutflows(uid).catch((e) => {
            console.error('fetchCofrinhoTripPayloadOutflows', e);
            return [];
        }),
        fetchHouseholdSummary(uid),
        fetchHouseholdMembers(uid),
        ...(includeLife
            ? lifeFetches
            : [Promise.resolve([]), Promise.resolve([]), Promise.resolve([]), Promise.resolve([])])
    ]);
}

function assemblePayloadFromSlices(slices, { includeLife }) {
    const [
        userDocRes,
        accRes,
        expRes,
        gainRes,
        debtRes,
        debtUpdRes,
        userNotifications,
        cofrinhoBundle,
        cofrinhoTripPayloadOutflows,
        household,
        householdMembers,
        userLifeTasksList,
        userLifeTaskCategoriesList,
        userLifeProjectsList,
        userLifeProjectTagsList
    ] = slices;

    return {
        userDocRes,
        accRes,
        expRes,
        gainRes,
        debtRes,
        debtUpdRes,
        userNotifications,
        cofrinhoBundle,
        cofrinhoTripPayloadOutflows,
        household,
        householdMembers,
        userLifeTasksList: includeLife ? userLifeTasksList : [],
        userLifeTaskCategoriesList: includeLife ? userLifeTaskCategoriesList : [],
        userLifeProjectsList: includeLife ? userLifeProjectsList : [],
        userLifeProjectTagsList: includeLife ? userLifeProjectTagsList : []
    };
}

async function finalizeFinancePayload(uid, parts) {
    const userDoc = parts.userDocRes.rows[0] || null;
    const userAccounts = Array.isArray(parts.accRes) ? parts.accRes : parts.accRes.rows || [];
    let userExpensesRaw = parts.expRes.rows;
    userExpensesRaw = await repairRecurrenceGroupsIfNeeded(uid, userExpensesRaw, userAccounts);

    const userGainsRaw = parts.gainRes.rows;
    const userDebts = parts.debtRes.rows;
    const userDebtUpdatesRaw = parts.debtUpdRes.rows;

    const userExpenses = userExpensesRaw.map(normalizeMovement);
    const userGains = userGainsRaw.map(normalizeMovement);
    const userDebtUpdates = userDebtUpdatesRaw.map(normalizeMovement);

    const expenseSplitRequests = await fetchExpenseSplitBundleForUser(uid);
    const userProfileForPayload = userDoc ? normalizeUserDoc(userSafe(userDoc)) : null;
    const splitForBalance = (expenseSplitRequests?.outgoing ?? []).filter((s) => s.status === 'accepted');
    const userAccountsWithBalance = attachComputedCashBalances(
        userAccounts,
        userExpenses,
        userGains,
        userProfileForPayload,
        splitForBalance
    );

    const cofrinho = normalizeCofrinhoBundleParts(parts.cofrinhoBundle);

    return {
        userProfile: userProfileForPayload,
        userAccounts: userAccountsWithBalance,
        userExpenses,
        userGains,
        cofrinhoBuckets: cofrinho.cofrinhoBuckets,
        cofrinhoApplications: cofrinho.cofrinhoApplications,
        cofrinhoBucketGoals: cofrinho.cofrinhoBucketGoals,
        cofrinhoMonthlyBalances: cofrinho.cofrinhoMonthlyBalances,
        cofrinhoTripPayloadOutflows: Array.isArray(parts.cofrinhoTripPayloadOutflows)
            ? parts.cofrinhoTripPayloadOutflows
            : [],
        userDebts,
        userDebtUpdates,
        expenseSplitRequests,
        userNotifications: Array.isArray(parts.userNotifications) ? parts.userNotifications : [],
        household: parts.household,
        householdMembers: parts.householdMembers,
        userLifeTasks: Array.isArray(parts.userLifeTasksList) ? parts.userLifeTasksList : [],
        userLifeTaskCategories: Array.isArray(parts.userLifeTaskCategoriesList)
            ? parts.userLifeTaskCategoriesList
            : [],
        userLifeProjects: Array.isArray(parts.userLifeProjectsList) ? parts.userLifeProjectsList : [],
        userLifeProjectTags: Array.isArray(parts.userLifeProjectTagsList)
            ? parts.userLifeProjectTagsList
            : []
    };
}

/**
 * @param {string} uid
 * @param {{ includeLife?: boolean, runMaintenance?: boolean }} [options]
 */
export async function buildFinanceDataPayload(uid, options = {}) {
    const includeLife = options.includeLife !== false;
    const runMaintenance = options.runMaintenance !== false;
    const t0 = Date.now();
    const parts = { maintenanceMs: 0, parallelFetchMs: 0, finalizeMs: 0, groupRepairMs: 0 };

    await ensureHouseholdForUser(uid);

    if (runMaintenance) {
        const m0 = Date.now();
        await runExpenseMaintenanceBeforeRead(uid);
        parts.maintenanceMs = Date.now() - m0;
    }

    const f0 = Date.now();
    const slices = await fetchParallelUserSlices(uid, { includeLife });
    parts.parallelFetchMs = Date.now() - f0;

    const assembled = assemblePayloadFromSlices(slices, { includeLife });

    const z0 = Date.now();
    const payload = await finalizeFinancePayload(uid, assembled);
    parts.finalizeMs = Date.now() - z0;

    logFinanceDataTiming(uid, parts, Date.now() - t0);
    return payload;
}

function deferredMaintenanceNotes(uid, userExpensesRaw, userAccounts) {
    const notes = [];
    const groups = groupExpensesByRecurrenceGroupId(userExpensesRaw);
    const accountById = new Map((userAccounts ?? []).map((a) => [String(a.id), a]));
    if (recurrenceGroupIdsNeedingScheduleRepair(groups).size > 0) {
        notes.push('Há grupos de recorrência cujo cronograma a rota web repararia antes de devolver o bundle.');
    }
    if (recurrenceGroupIdsNeedingCardSubscriptionConsolidation(groups, accountById).size > 0) {
        notes.push('Há assinaturas de cartão que a rota web consolidaria antes de devolver o bundle.');
    }
    if (!uid) return notes;
    return notes;
}

async function fetchParallelUserSlicesReadOnly(uid) {
    return Promise.all([
        query(
            `SELECT
                id,
                email,
                name,
                password_hash AS "passwordHash",
                created_at AS "createdAt",
                currency,
                has_completed_tour AS "hasCompletedTour",
                profile_photo_url AS "profilePhotoURL",
                role,
                finance_preferences AS "financePreferences",
                finance_anchor_month AS "financeAnchorMonth",
                balance_offset AS "balanceOffset"
             FROM users
             WHERE id = $1`,
            [uid]
        ),
        queryAccountsForUserReadOnly(uid),
        query(EXPENSE_SELECT, [uid]),
        query(
            `SELECT
                g.id,
                g.revision,
                g.user_id AS "userId",
                g.account_id AS "accountId",
                g.category,
                g.subcategory,
                g.amount,
                g.description,
                g.date,
                g.is_paid AS "isPaid",
                g.recurrence_group_id AS "recurrenceGroupId",
                g.related_expense_id AS "relatedExpenseId",
                g.reference_only AS "referenceOnly"
             FROM gains g
             WHERE ${gainsOnHouseholdAccountsSql(1)}`,
            [uid]
        ),
        query(
            `SELECT
                id,
                user_id AS "userId",
                company,
                notes,
                created_at AS "createdAt",
                updated_at AS "updatedAt",
                is_closed AS "isClosed",
                color_key AS "colorKey",
                initial_amount AS "initialAmount",
                last_offer_discount_percent AS "lastOfferDiscountPercent"
             FROM debts
             WHERE user_id = $1
             ORDER BY LOWER(TRIM(company)) ASC`,
            [uid]
        ),
        query(
            `SELECT
                id,
                user_id AS "userId",
                debt_id AS "debtId",
                date,
                amount,
                description,
                created_at AS "createdAt"
             FROM debt_updates
             WHERE user_id = $1`,
            [uid]
        ),
        fetchNotificationsForUser(uid),
        fetchCofrinhoBundleReadOnly(uid),
        fetchCofrinhoTripPayloadOutflowsReadOnly(uid),
        fetchHouseholdSummaryReadOnly(uid),
        fetchHouseholdMembersReadOnly(uid)
    ]);
}

async function finalizeFinancePayloadReadOnly(parts) {
    const userDoc = parts.userDocRes.rows[0] || null;
    const userAccounts = Array.isArray(parts.accRes) ? parts.accRes : parts.accRes.rows || [];
    const userExpensesRaw = parts.expRes.rows;
    const userGainsRaw = parts.gainRes.rows;
    const userDebts = parts.debtRes.rows;
    const userDebtUpdatesRaw = parts.debtUpdRes.rows;

    const userExpenses = userExpensesRaw.map(normalizeMovement);
    const userGains = userGainsRaw.map(normalizeMovement);
    const userDebtUpdates = userDebtUpdatesRaw.map(normalizeMovement);

    const expenseSplitRequests = await fetchExpenseSplitBundleForUser(parts.uid);
    const userProfileForPayload = userDoc ? normalizeUserDoc(userSafe(userDoc)) : null;
    const splitForBalance = (expenseSplitRequests?.outgoing ?? []).filter((s) => s.status === 'accepted');
    const userAccountsWithBalance = attachComputedCashBalances(
        userAccounts,
        userExpenses,
        userGains,
        userProfileForPayload,
        splitForBalance
    );

    const notes = deferredMaintenanceNotes(parts.uid, userExpensesRaw, userAccounts);
    if (parts.household?.missingHousehold) {
        notes.push('Usuário sem household persistido. A rota web criaria a casa e vincularia contas.');
    }
    if (parts.cofrinhoBundle?.missingSchema) {
        notes.push('Schema de cofrinhos incompleto. A rota web tentaria criar tabelas/colunas.');
    }
    if ((parts.cofrinhoBundle?.cofrinhoBuckets || []).length === 0) {
        notes.push('Nenhuma caixinha persistida. A rota web criaria as caixinhas padrão e a subcategoria Pool.');
    }

    const cofrinho = normalizeCofrinhoBundleParts(parts.cofrinhoBundle);

    return {
        userProfile: userProfileForPayload,
        userAccounts: userAccountsWithBalance,
        userExpenses,
        userGains,
        cofrinhoBuckets: cofrinho.cofrinhoBuckets,
        cofrinhoApplications: cofrinho.cofrinhoApplications,
        cofrinhoBucketGoals: cofrinho.cofrinhoBucketGoals,
        cofrinhoMonthlyBalances: cofrinho.cofrinhoMonthlyBalances,
        cofrinhoTripPayloadOutflows: Array.isArray(parts.cofrinhoTripPayloadOutflows)
            ? parts.cofrinhoTripPayloadOutflows
            : [],
        userDebts,
        userDebtUpdates,
        expenseSplitRequests,
        userNotifications: Array.isArray(parts.userNotifications) ? parts.userNotifications : [],
        household: parts.household,
        householdMembers: parts.householdMembers,
        userLifeTasks: [],
        userLifeTaskCategories: [],
        userLifeProjects: [],
        userLifeProjectTags: [],
        readOnlyMeta: {
            readOnly: true,
            skippedMaintenance: true,
            notes
        }
    };
}

/** Monta bundle read-only — requer `withReadOnlyTransaction` ativo se quiser uma única transação. */
export async function buildFinanceDataPayloadReadOnlyInContext(uid) {
    const slices = await fetchParallelUserSlicesReadOnly(uid);
    const assembled = assemblePayloadFromSlices(slices, { includeLife: false });
    return finalizeFinancePayloadReadOnly({ ...assembled, uid });
}

/** Bundle financeiro estritamente de leitura. Não chama ensure/repair/upsert. */
export async function buildFinanceDataPayloadReadOnly(uid) {
    return withReadOnlyTransaction(() => buildFinanceDataPayloadReadOnlyInContext(uid));
}

/** Domínio vida/tarefas — segundo request do React após o core. */
export async function buildFinanceDataLifePayload(uid) {
    const t0 = Date.now();
    const [userLifeTasks, userLifeTaskCategories, userLifeProjects, userLifeProjectTags] =
        await Promise.all([
            fetchUserLifeTasks(uid).catch((e) => {
                console.error('fetchUserLifeTasks', e);
                return [];
            }),
            fetchUserLifeTaskCategories(uid).catch((e) => {
                console.error('fetchUserLifeTaskCategories', e);
                return [];
            }),
            fetchUserLifeProjects(uid).catch((e) => {
                console.error('fetchUserLifeProjects', e);
                return [];
            }),
            fetchUserLifeProjectTags(uid).catch((e) => {
                console.error('fetchUserLifeProjectTags', e);
                return [];
            })
        ]);

    logFinanceDataTiming(uid, { lifeOnlyMs: Date.now() - t0 }, Date.now() - t0);

    return {
        userLifeTasks: Array.isArray(userLifeTasks) ? userLifeTasks : [],
        userLifeTaskCategories: Array.isArray(userLifeTaskCategories) ? userLifeTaskCategories : [],
        userLifeProjects: Array.isArray(userLifeProjects) ? userLifeProjects : [],
        userLifeProjectTags: Array.isArray(userLifeProjectTags) ? userLifeProjectTags : []
    };
}

export { emptyLifeFields };