import crypto from 'node:crypto';
import { travelDocumentFromFinancePreferences } from '../motor/viagens/travel-document.js';
import { pickPrimaryCashAccounts } from '../motor/dinheiro/primary-cash-balance.js';
import {
    accountConflictsWithExisting,
    duplicateAccountErrorMessage
} from '../motor/dinheiro/account-uniqueness.js';
import { isCashBalanceAccountType } from '../legacy-web/js/core/utils.js';
import { enrichInstitutionWalletFunctions } from '../motor/dinheiro/wallet-institution-functions.js';
import { computeCashBalanceForAccountIdAsOf } from '../legacy-web/js/core/cash-balance.js';
import { query, withTransaction } from './db.js';

function httpError(message, statusCode = 400) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
}

/** Colunas padrão de accounts (com titular usuário). */
export const ACCOUNT_SELECT_FIELDS = `
    a.id,
    a.user_id AS "userId",
    a.household_id AS "householdId",
    a.holder_user_id AS "holderUserId",
    a.name,
    a.type,
    a.initial_balance AS "initialBalance",
    a.holder_name AS "holderName",
    a.plastic_tone AS "plasticTone",
    a.plastic_color AS "plasticColor",
    a."limit",
    a.close_day AS "closeDay",
    a.due_day AS "dueDay",
    a.linked_account_id AS "linkedAccountId",
    COALESCE(a.wallet_functions, '[]'::jsonb) AS "walletFunctions",
    COALESCE(a.is_primary_cash, false) AS "isPrimaryCash",
    a.pluggy_item_id AS "pluggyItemId",
    a.pluggy_account_id AS "pluggyAccountId",
    hu.name AS "holderUserName",
    hu.email AS "holderUserEmail"`;

export const ACCOUNT_FROM_JOIN = `
    FROM accounts a
    LEFT JOIN users hu ON hu.id = a.holder_user_id`;

export function householdIdsForUserSql(paramIndex = 1) {
    return `(SELECT household_id FROM household_members WHERE user_id = $${paramIndex})`;
}

export function accountsVisibleToUserSql(uidParamIndex = 1) {
    return `a.household_id IN ${householdIdsForUserSql(uidParamIndex)}`;
}

export function expensesOnHouseholdAccountsSql(uidParamIndex = 1) {
    return `e.account_id IN (
        SELECT a.id FROM accounts a
        WHERE ${accountsVisibleToUserSql(uidParamIndex)}
    )`;
}

/**
 * @param {number} uidParamIndex
 * @param {string | null | undefined} alias Tabela aliasada (`e`); omita ou `''` em UPDATE/DELETE sem alias.
 */
export function expenseAccessibleToUserSql(uidParamIndex = 1, alias = 'e') {
    const prefix = alias ? `${alias}.` : '';
    return `(
        ${prefix}user_id = $${uidParamIndex}
        OR ${prefix}account_id IN (
            SELECT a.id FROM accounts a
            WHERE ${accountsVisibleToUserSql(uidParamIndex)}
        )
    )`;
}

/** Aplicação de cofrinho visível pelo autor ou pela saída alocada na casa. */
export function cofrinhoApplicationAccessibleSql(uidParamIndex = 1) {
    return `(
        cofrinho_applications.user_id = $${uidParamIndex}
        OR EXISTS (
            SELECT 1 FROM expenses e
            WHERE e.id = cofrinho_applications.allocated_expense_id
              AND ${expenseAccessibleToUserSql(uidParamIndex, 'e')}
        )
    )`;
}

/** Reconciliação mensal visível pelo autor ou pela caixinha acessível na casa. */
export function cofrinhoMonthlyBalanceAccessibleSql(uidParamIndex = 1) {
    return `(
        cofrinho_monthly_balances.user_id = $${uidParamIndex}
        OR cofrinho_monthly_balances.bucket_id IN (
            SELECT id FROM cofrinho_buckets WHERE ${cofrinhoBucketAccessibleSql(uidParamIndex)}
        )
    )`;
}

/** Caixinha do usuário ou caixinha-viagem da mesma casa. */
export function cofrinhoBucketAccessibleSql(uidParamIndex = 1) {
    return `(
        user_id = $${uidParamIndex}
        OR (
            trip_id IS NOT NULL
            AND trip_id IN (
                SELECT t.id FROM trips t
                WHERE t.household_id IN ${householdIdsForUserSql(uidParamIndex)}
            )
        )
    )`;
}

export function gainsOnHouseholdAccountsSql(uidParamIndex = 1) {
    return `g.account_id IN (
        SELECT a.id FROM accounts a
        WHERE ${accountsVisibleToUserSql(uidParamIndex)}
    )`;
}

/**
 * Garante uma casa para o usuário e associa contas existentes.
 * @returns {Promise<string>} householdId
 */
export async function ensureHouseholdForUser(uid) {
    const { rows: mem } = await query(
        `SELECT household_id AS "householdId" FROM household_members WHERE user_id = $1 LIMIT 1`,
        [uid]
    );
    let householdId = mem[0]?.householdId;
    if (!householdId) {
        householdId = crypto.randomUUID();
        await withTransaction(async (client) => {
            await client.query(`INSERT INTO households (id, name) VALUES ($1, $2)`, [householdId, 'Minha casa']);
            await client.query(
                `INSERT INTO household_members (household_id, user_id, role) VALUES ($1, $2, 'owner')`,
                [householdId, uid]
            );
            await client.query(
                `UPDATE accounts
                 SET household_id = $1,
                     holder_user_id = COALESCE(holder_user_id, user_id)
                 WHERE user_id = $2`,
                [householdId, uid]
            );
        });
    } else {
        await query(
            `UPDATE accounts
             SET household_id = $1,
                 holder_user_id = COALESCE(holder_user_id, user_id)
             WHERE user_id = $2 AND (household_id IS NULL OR holder_user_id IS NULL)`,
            [householdId, uid]
        );
    }
    return householdId;
}

export async function fetchHouseholdMembers(uid) {
    await ensureHouseholdForUser(uid);
    const { rows } = await query(
        `SELECT u.id, u.name, u.email, hm.role, u.profile_photo_url AS "profilePhotoURL",
                u.finance_preferences AS "financePreferences"
         FROM household_members hm
         JOIN users u ON u.id = hm.user_id
         WHERE hm.household_id IN ${householdIdsForUserSql(1)}
         ORDER BY LOWER(u.name), u.email`,
        [uid]
    );
    return rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        role: r.role,
        profilePhotoURL: r.profilePhotoURL,
        travelDocument: travelDocumentFromFinancePreferences(r.financePreferences)
    }));
}

export async function usersShareHousehold(userA, userB) {
    if (!userA || !userB || userA === userB) return false;
    await ensureHouseholdForUser(userA);
    const { rows } = await query(
        `SELECT 1
         FROM household_members ha
         INNER JOIN household_members hb ON ha.household_id = hb.household_id
         WHERE ha.user_id = $1 AND hb.user_id = $2
         LIMIT 1`,
        [userA, userB]
    );
    return Boolean(rows[0]);
}

export async function fetchHouseholdSummary(uid) {
    const householdId = await ensureHouseholdForUser(uid);
    const { rows } = await query(`SELECT id, name, created_at AS "createdAt" FROM households WHERE id = $1`, [
        householdId
    ]);
    return rows[0] || { id: householdId, name: 'Minha casa' };
}

/** Impede outra linha com a mesma instituição/função para o mesmo titular na casa. */
export async function assertAccountUniquenessInHousehold(uid, candidate, excludeAccountId = null) {
    const accounts = await queryAccountsForUser(uid);
    const conflict = accountConflictsWithExisting(accounts, candidate, excludeAccountId);
    if (conflict) {
        throw httpError(duplicateAccountErrorMessage(conflict, candidate), 400);
    }
}

export async function assertAccountAccessible(accountId, uid) {
    const { rows } = await query(
        `SELECT a.id FROM accounts a
         WHERE a.id = $1 AND ${accountsVisibleToUserSql(2)}`,
        [accountId, uid]
    );
    if (!rows[0]) throw httpError('Conta não encontrada ou inválida', 400);
}

export async function validateHolderUserId(holderUserId, _uid) {
    const hid = String(holderUserId || '').trim();
    if (!hid) throw httpError('Selecione o titular.', 400);
    const { rows } = await query(`SELECT id FROM users WHERE id = $1 LIMIT 1`, [hid]);
    if (!rows[0]) throw httpError('Usuário titular inválido.', 400);
    return hid;
}

export async function addHouseholdMemberByEmail(inviterUid, rawEmail) {
    const email = String(rawEmail || '')
        .trim()
        .toLowerCase();
    if (!email || !email.includes('@')) throw httpError('E-mail inválido.', 400);

    const { rows: inviteeRows } = await query(`SELECT id, name, email FROM users WHERE LOWER(email) = $1 LIMIT 1`, [
        email
    ]);
    const invitee = inviteeRows[0];
    if (!invitee) throw httpError('Nenhum usuário com este e-mail.', 404);
    if (invitee.id === inviterUid) throw httpError('Você já faz parte da casa.', 400);

    const inviterHouseholdId = await ensureHouseholdForUser(inviterUid);

    const { rows: invMem } = await query(
        `SELECT household_id AS "householdId" FROM household_members WHERE user_id = $1 LIMIT 1`,
        [invitee.id]
    );
    const inviteeHouseholdId = invMem[0]?.householdId;

    if (inviteeHouseholdId === inviterHouseholdId) {
        return { member: invitee, alreadyMember: true };
    }

    if (inviteeHouseholdId) {
        const { rows: cnt } = await query(
            `SELECT COUNT(*)::int AS n FROM household_members WHERE household_id = $1`,
            [inviteeHouseholdId]
        );
        if (cnt[0]?.n > 1) {
            throw httpError('Este usuário já participa de outra casa com mais membros.', 409);
        }
    }

    await withTransaction(async (client) => {
        if (inviteeHouseholdId) {
            await client.query(`DELETE FROM household_members WHERE household_id = $1`, [inviteeHouseholdId]);
            await client.query(`DELETE FROM households WHERE id = $1`, [inviteeHouseholdId]);
        }
        await client.query(
            `INSERT INTO household_members (household_id, user_id, role)
             VALUES ($1, $2, 'member')
             ON CONFLICT (household_id, user_id) DO NOTHING`,
            [inviterHouseholdId, invitee.id]
        );
        await client.query(
            `UPDATE accounts
             SET household_id = $1,
                 holder_user_id = COALESCE(holder_user_id, user_id)
             WHERE user_id = $2`,
            [inviterHouseholdId, invitee.id]
        );
    });

    return { member: invitee, alreadyMember: false };
}

export function registerHouseholdRoutes(app, { requireAuth }) {
    app.get('/api/household', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const [household, members] = await Promise.all([
                fetchHouseholdSummary(uid),
                fetchHouseholdMembers(uid)
            ]);
            res.json({ household, members });
        } catch (e) {
            console.error('GET /api/household', e);
            res.status(500).json({ error: e.message || 'Erro ao carregar casa' });
        }
    });

    app.post('/api/household/members', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const email = req.body?.email;
            const result = await addHouseholdMemberByEmail(uid, email);
            const members = await fetchHouseholdMembers(uid);
            res.json({ ...result, members });
        } catch (e) {
            console.error('POST /api/household/members', e);
            const code = e.statusCode || 500;
            res.status(code).json({ error: e.message || 'Erro ao adicionar membro' });
        }
    });
}

export async function fetchAccountByIdForUser(accountId, uid) {
    const { rows } = await query(
        `SELECT ${ACCOUNT_SELECT_FIELDS}
         ${ACCOUNT_FROM_JOIN}
         WHERE a.id = $1 AND ${accountsVisibleToUserSql(2)}`,
        [accountId, uid]
    );
    return rows[0] || null;
}

export async function clearOtherPrimaryCashAccounts(uid, keepAccountId) {
    if (!keepAccountId) return;
    await query(
        `UPDATE accounts a
         SET is_primary_cash = false
         WHERE a.id <> $1
           AND a.is_primary_cash = true
           AND ${accountsVisibleToUserSql(2)}`,
        [keepAccountId, uid]
    );
}

/** Se várias contas estiverem marcadas como principal, mantém uma (prioridade corrente) e corrige o banco. */
export async function reconcilePrimaryCashAccounts(uid, accounts) {
    const list = Array.isArray(accounts) ? accounts : [];
    const flagged = list.filter((a) => a?.isPrimaryCash === true);
    const eligible = flagged.filter((a) => isCashBalanceAccountType(a.type));

    if (flagged.length > 0 && eligible.length === 0) {
        await query(
            `UPDATE accounts a
             SET is_primary_cash = false
             WHERE a.is_primary_cash = true
               AND ${accountsVisibleToUserSql(1)}`,
            [uid]
        );
        return list.map((a) => ({ ...a, isPrimaryCash: false }));
    }

    if (eligible.length === 1) {
        const winner = eligible[0];
        if (flagged.length > 1) {
            await clearOtherPrimaryCashAccounts(uid, winner.id);
            return list.map((a) => ({ ...a, isPrimaryCash: a.id === winner.id }));
        }
        return list;
    }

    const pick = pickPrimaryCashAccounts(list, isCashBalanceAccountType);
    const winner = pick?.[0];
    if (!winner?.id) return list;

    await clearOtherPrimaryCashAccounts(uid, winner.id);
    await query(
        `UPDATE accounts a
         SET is_primary_cash = true
         WHERE a.id = $1 AND ${accountsVisibleToUserSql(2)}`,
        [winner.id, uid]
    );
    return list.map((a) => ({ ...a, isPrimaryCash: a.id === winner.id }));
}

export async function queryAccountsForUser(uid) {
    await ensureHouseholdForUser(uid);
    const { rows } = await query(
        `SELECT ${ACCOUNT_SELECT_FIELDS}
         ${ACCOUNT_FROM_JOIN}
         WHERE ${accountsVisibleToUserSql(1)}
         ORDER BY LOWER(a.name), a.type`,
        [uid]
    );
    const reconciled = await reconcilePrimaryCashAccounts(uid, rows);
    return enrichInstitutionWalletFunctions(reconciled);
}

/** Mesma regra de conta principal, só em memória — não grava `is_primary_cash`. */
export function reconcilePrimaryCashAccountsInMemory(accounts) {
    const list = Array.isArray(accounts) ? accounts : [];
    const flagged = list.filter((a) => a?.isPrimaryCash === true);
    const eligible = flagged.filter((a) => isCashBalanceAccountType(a.type));

    if (flagged.length > 0 && eligible.length === 0) {
        return list.map((a) => ({ ...a, isPrimaryCash: false }));
    }

    if (eligible.length === 1) {
        const winner = eligible[0];
        if (flagged.length > 1) {
            return list.map((a) => ({ ...a, isPrimaryCash: a.id === winner.id }));
        }
        return list;
    }

    const pick = pickPrimaryCashAccounts(list, isCashBalanceAccountType);
    const winner = pick?.[0];
    if (!winner?.id) return list;
    return list.map((a) => ({ ...a, isPrimaryCash: a.id === winner.id }));
}

export async function queryAccountsForUserReadOnly(uid) {
    const { rows } = await query(
        `SELECT ${ACCOUNT_SELECT_FIELDS}
         ${ACCOUNT_FROM_JOIN}
         WHERE ${accountsVisibleToUserSql(1)}
         ORDER BY LOWER(a.name), a.type`,
        [uid]
    );
    return enrichInstitutionWalletFunctions(reconcilePrimaryCashAccountsInMemory(rows));
}

export async function fetchHouseholdMembersReadOnly(uid) {
    const { rows } = await query(
        `SELECT u.id, u.name, u.email, hm.role, u.profile_photo_url AS "profilePhotoURL",
                u.finance_preferences AS "financePreferences"
         FROM household_members hm
         JOIN users u ON u.id = hm.user_id
         WHERE hm.household_id IN ${householdIdsForUserSql(1)}
         ORDER BY LOWER(u.name), u.email`,
        [uid]
    );
    return rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        role: r.role,
        profilePhotoURL: r.profilePhotoURL,
        travelDocument: travelDocumentFromFinancePreferences(r.financePreferences)
    }));
}

export async function fetchHouseholdSummaryReadOnly(uid) {
    const { rows: mem } = await query(
        `SELECT household_id AS "householdId" FROM household_members WHERE user_id = $1 LIMIT 1`,
        [uid]
    );
    const householdId = mem[0]?.householdId;
    if (!householdId) {
        return { id: null, name: null, missingHousehold: true };
    }
    const { rows } = await query(`SELECT id, name, created_at AS "createdAt" FROM households WHERE id = $1`, [
        householdId
    ]);
    return rows[0] || { id: householdId, name: 'Minha casa' };
}

/** Contas, movimentos e perfil no escopo da casa — mesmo critério que `/api/data` e conta principal. */
export async function fetchCashBalanceInputs(uid) {
    await ensureHouseholdForUser(uid);
    const [userRes, userAccounts, expRes, gainRes] = await Promise.all([
        query(
            `SELECT finance_preferences AS "financePreferences", balance_offset AS "balanceOffset"
             FROM users WHERE id = $1`,
            [uid]
        ),
        queryAccountsForUser(uid),
        query(
            `SELECT
                e.id,
                e.account_id AS "accountId",
                e.amount,
                e.date,
                e.is_paid AS "isPaid",
                e.reference_only AS "referenceOnly",
                e.installment_count AS "installmentCount",
                e.cash_out_confirmed_periods AS "cashOutConfirmedPeriods",
                e.recurring_monthly AS "recurringMonthly"
             FROM expenses e
             WHERE ${expensesOnHouseholdAccountsSql(1)}`,
            [uid]
        ),
        query(
            `SELECT
                g.account_id AS "accountId",
                g.amount,
                g.date,
                g.is_paid AS "isPaid",
                g.reference_only AS "referenceOnly"
             FROM gains g
             WHERE ${gainsOnHouseholdAccountsSql(1)}`,
            [uid]
        )
    ]);
    const user = userRes.rows[0] || null;
    const userProfile = user
        ? {
              financePreferences: user.financePreferences,
              balanceOffset: Number(user.balanceOffset) || 0
          }
        : null;
    return {
        userProfile,
        userAccounts,
        userExpenses: expRes.rows.filter((e) => !e.referenceOnly),
        userGains: gainRes.rows.filter((g) => !g.referenceOnly)
    };
}

/** Saldo de caixa calculado no servidor (mesmo motor do dashboard) — evita divergência no browser. */
export function attachComputedCashBalances(
    accounts,
    expenses,
    gains,
    userProfile,
    splitRequests = []
) {
    const asOf = new Date();
    asOf.setHours(23, 59, 59, 999);
    const list = Array.isArray(accounts) ? accounts : [];
    return list.map((acc) => {
        if (!isCashBalanceAccountType(acc.type)) {
            return { ...acc, balance: Number(acc.initialBalance) || 0 };
        }
        const balance = computeCashBalanceForAccountIdAsOf(
            acc.id,
            list,
            expenses,
            gains,
            asOf,
            userProfile,
            splitRequests
        );
        return { ...acc, balance };
    });
}
