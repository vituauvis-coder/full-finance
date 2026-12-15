import './load-env.js';
import crypto from 'node:crypto';
import os from 'node:os';
import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { query, withTransaction } from './db.js';

/** Queda do Postgres no meio de uma rota async não pode derrubar a API (e o Vite junto). */
process.on('unhandledRejection', (err) => {
    const message = err instanceof Error ? err.stack || err.message : String(err);
    console.error('unhandledRejection', message);
});
import { safeUpsertBalanceSnapshot } from './balance-snapshot.js';
import { getDashboardBalanceAtPeriodEnd, setManualBalance, addLedgerEntryForMovement } from './balance-ledger.js';
import { referenceOnlyForUserMovement } from './reference-only.js';
import { repairUserExpenseSeries } from './repair-expense-series.js';
import { fetchExpenseSplitBundleForUser } from './expense-splits.js';
import {
    maybeCreateSplitReimbursementOnAccept,
    maybeCreateSplitReimbursementOnRecipientMarkedPaid
} from './split-reimbursement.js';
import {
    fetchNotificationsForUser,
    markNotificationsReadForUser,
    notifySplitRequesterOnRecipientCashOutConfirm
} from './user-notifications.js';
import { COFRINHO_CATEGORY, fetchCofrinhoBundle } from './cofrinho-allocation.js';
import { fetchCofrinhoTripPayloadOutflows } from './cofrinho-trip-outflows.js';
import {
    assertAccountAccessible,
    ensureHouseholdForUser,
    expenseAccessibleToUserSql,
    expensesOnHouseholdAccountsSql,
    gainsOnHouseholdAccountsSql,
    fetchHouseholdMembers,
    fetchHouseholdSummary,
    queryAccountsForUser,
    validateHolderUserId,
    accountsVisibleToUserSql,
    fetchAccountByIdForUser,
    clearOtherPrimaryCashAccounts,
    assertAccountUniquenessInHousehold,
    attachComputedCashBalances,
    ACCOUNT_SELECT_FIELDS,
    ACCOUNT_FROM_JOIN
} from './household.js';
import { registerHealthRoutes } from './routes/health.routes.js';
import { registerAuthRoutes } from './routes/auth.routes.js';
import { registerDomainRoutes } from './routes/register-domain-routes.js';
import { ensureExpenseTripLinkColumns } from './migrations/expense-trip-link.js';
import { ensureCofrinhoViagemLedgerColumns } from './migrations/cofrinho-viagem-ledger.js';
import { ensureCofrinhoBucketGoalDeadlineColumn } from './migrations/cofrinho-bucket-goal-deadline.js';
import { fetchUserLifeTasks } from './life-tasks.js';
import { fetchUserLifeProjects } from './life-projects.js';
import { fetchUserLifeProjectTags } from './life-project-tags.js';
import { fetchUserLifeTaskCategories } from './life-task-categories.js';
import { ensureTasksSchema } from './migrations/ensure-tasks-schema.js';
import { ensureCofrinhoMonthlyBalancesTable } from './migrations/cofrinho-monthly-balances.js';
import { ensureAccountWalletColumns } from './migrations/account-wallet-columns.js';
import { ensureAgentIntegration } from './migrations/agent-integration.js';
import { ensurePluggyOpenFinance } from './migrations/pluggy-open-finance.js';
import { registerOpenFinanceRoutes } from './routes/open-finance.routes.js';
import { requireAuth, requireAdmin } from './middleware/auth.js';
import { agentBearerMiddleware, agentScopeGuard } from './middleware/agent-auth.js';
import { createSessionMiddleware } from './session-middleware.js';
import { parseClientDate } from './parse-movement-date.js';
import { movementTraceFromRequest, isExternalRefUniqueViolation } from './movement-trace.js';
import { registerAgentTokenRoutes } from './routes/agent-tokens.routes.js';
import { registerFinanceAgentRoutes } from './routes/finance-agent.routes.js';
import { publicAuthUser, ROLE_USER, ROLE_ADMIN, userIsAdmin } from './lib/roles.js';
import {
    backupContentType,
    backupFilename,
    checkBackupRateLimit,
    checkPgDumpAvailable,
    isDatabaseBackupEnabled,
    recordBackupAttempt,
    spawnPgDump
} from './db-backup.js';
import { AppBrand, AppBrandKey } from '../legacy-web/js/core/app-brand.js';
import { getInstallmentDueDates } from '../legacy-web/js/core/credit-installments.js';
import { isLoanExpense } from '../motor/dinheiro/loan-expense.js';
import { mergeFinancePreferences } from '../motor/dinheiro/finance-preferences.js';
import {
    calendarDayKeyFromDate,
    mergeCashOutPaidOn,
    monthKeyFromDate
} from '../motor/dinheiro/cash-out-periods.js';
import { movementCivilDate } from '../motor/dinheiro/movement-date.js';
import {
    recurrenceSeriesNeedsRepair,
    reconcileRecurrenceSeriesPeersForDisplay
} from '../motor/dinheiro/recurrence-series-reconcile.js';
import { isCreditCardType } from '../motor/dinheiro/account-type.js';
import { isCardFaturaLinkedSubscription } from '../motor/dinheiro/credit-installments.js';
import { buildPendingCashOutItems } from '../legacy-web/js/features/finance/pending-cash-outs.js';
import { isCashBalanceAccountType } from '../legacy-web/js/core/utils.js';
import { ensureLinkedPlastics } from './wallet-linked-plastics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'platform', 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

const PORT = Number(process.env.PORT || 3001);
/** `0.0.0.0` = API acessível na rede local; `127.0.0.1` = só neste PC */
const HOST = process.env.HOST || '0.0.0.0';
const SESSION_SECRET = process.env.SESSION_SECRET || `${AppBrand.STORAGE_PREFIX}-local-dev-change-me`;

/** Origens extras para CORS (ex.: https://seu-app.vercel.app). Vírgula = várias. */
function parseExtraCorsOrigins() {
    const raw = [process.env.CORS_ORIGINS, process.env.FRONTEND_URL].filter(Boolean).join(',');
    return raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
}

const EXTRA_CORS_ORIGINS = parseExtraCorsOrigins();
const LOCALHOST_ORIGIN_REGEX = [/localhost:\d+$/, /127\.0\.0\.1:\d+$/];
/** Dev na rede local (ex. http://192.168.x.x:5174) — cookie/CORS alinhados ao localhost. */
const DEV_LAN_ORIGIN_REGEX =
    /^https?:\/\/(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}):\d+$/;

function corsAllowedOrigin(origin) {
    if (!origin) return true;
    if (LOCALHOST_ORIGIN_REGEX.some((re) => re.test(origin))) return true;
    if (process.env.NODE_ENV !== 'production' && DEV_LAN_ORIGIN_REGEX.test(origin)) return true;
    if (EXTRA_CORS_ORIGINS.includes(origin)) return true;
    return false;
}

/** Front em outro domínio (Vercel + API no Railway): cookie precisa SameSite=None; Secure. */
const crossSiteSession = EXTRA_CORS_ORIGINS.length > 0;

function logLanUrls(port) {
    const ips = Object.values(os.networkInterfaces())
        .flat()
        .filter((n) => n && n.family === 'IPv4' && !n.internal)
        .map((n) => n.address);
    const uniq = [...new Set(ips)];
    if (HOST !== '0.0.0.0' || uniq.length === 0) return;
    uniq.forEach((ip) => {
        console.log(`     Rede local: http://${ip}:${port}`);
    });
}

let APP_VERSION = '1.0.0';
try {
    APP_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version || APP_VERSION;
} catch {
    /* ignore */
}

/** Série diária de cadastros (últimos `days` dias, inclusive hoje). */
async function buildUserGrowthSeries(days) {
    const start = new Date();
    start.setDate(start.getDate() - (days - 1));
    start.setHours(0, 0, 0, 0);
    const { rows } = await query(
        `SELECT created_at AS "createdAt"
         FROM users
         WHERE created_at >= $1`,
        [start]
    );
    const users = rows;
    const buckets = [];
    for (let i = 0; i < days; i++) {
        const dayStart = new Date(start);
        dayStart.setDate(start.getDate() + i);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(dayStart);
        dayEnd.setDate(dayEnd.getDate() + 1);
        const count = users.filter((u) => {
            const c = new Date(u.createdAt);
            return c >= dayStart && c < dayEnd;
        }).length;
        buckets.push({
            date: dayStart.toISOString().slice(0, 10),
            label: dayStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
            count
        });
    }
    return buckets;
}


function ensureDirs() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const profileDir = path.join(UPLOAD_DIR, 'profile_pictures');
    if (!fs.existsSync(profileDir)) fs.mkdirSync(profileDir, { recursive: true });
}

function userSafe(u) {
    if (!u) return null;
    const { passwordHash: _, ...rest } = u;
    return rest;
}

function toFirestoreLikeDate(isoOrObj) {
    if (!isoOrObj) {
        const d = new Date(0);
        return { seconds: 0, nanoseconds: 0, toDate: () => d };
    }
    let d = movementCivilDate(isoOrObj);
    if (Number.isNaN(d.getTime())) d = new Date();
    const seconds = Math.floor(d.getTime() / 1000);
    return { seconds, nanoseconds: 0, toDate: () => d };
}

function normalizeMovement(t) {
    if (t == null) return t;
    const out = { ...t, date: toFirestoreLikeDate(t.date) };
    if (t.createdAt != null) {
        out.createdAt = toFirestoreLikeDate(t.createdAt);
    }
    if (t.referenceOnly != null) out.referenceOnly = Boolean(t.referenceOnly);
    if (t.isFixed != null) out.isFixed = Boolean(t.isFixed);
    const src = String(t.source ?? '').trim().toLowerCase();
    const ext = String(t.externalRef ?? t.external_ref ?? '').trim();
    if (src === 'pluggy' || ext.startsWith('pluggy:')) {
        const n = parseInt(String(t.installmentCount ?? t.installment_count ?? '1'), 10);
        if (Number.isFinite(n) && n > 1) out.installmentCount = 1;
    }
    return out;
}

function normalizeUserDoc(u) {
    return {
        ...u,
        createdAt: u.createdAt ? toFirestoreLikeDate(u.createdAt) : toFirestoreLikeDate(new Date().toISOString())
    };
}

ensureDirs();

query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS balance_offset double precision NOT NULL DEFAULT 0`).catch(e => console.error('Migration error:', e.message));

query(
    `ALTER TABLE expenses ADD COLUMN IF NOT EXISTS cash_out_paid_on jsonb NOT NULL DEFAULT '{}'::jsonb`
).catch((e) => {
    const msg = e?.message || String(e);
    if (!/already exists|duplicate column/i.test(msg)) console.error('Migration cash_out_paid_on:', msg);
});

query(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS is_fixed boolean NOT NULL DEFAULT false`).catch((e) => {
    const msg = e?.message || String(e);
    if (!/already exists|duplicate column/i.test(msg)) console.error('Migration is_fixed:', msg);
});

void ensureExpenseTripLinkColumns().catch((e) => {
    console.error('[migration] expense trip link (boot):', e?.message || e);
});

void ensureCofrinhoViagemLedgerColumns().catch((e) => {
    console.error('[migration] cofrinho viagem ledger (boot):', e?.message || e);
});

void ensureCofrinhoBucketGoalDeadlineColumn().catch((e) => {
    console.error('[migration] cofrinho goal deadline (boot):', e?.message || e);
});

void ensureTasksSchema().catch((e) => {
    console.error('[migration] tasks schema (boot):', e?.message || e);
});

void ensureCofrinhoMonthlyBalancesTable().catch((e) => {
    console.error('[migration] cofrinho monthly balances (boot):', e?.message || e);
});

void ensureAgentIntegration().catch((e) => {
    console.error('[migration] agent integration (boot):', e?.message || e);
});

void ensurePluggyOpenFinance().catch((e) => {
    console.error('[migration] pluggy open finance (boot):', e?.message || e);
});

/** Data URLs em Base64 excedem VARCHAR curtos; sem TEXT a foto não persiste após F5. */
query(
    `ALTER TABLE users ALTER COLUMN profile_photo_url TYPE text USING profile_photo_url::text`
).catch((e) => {
    const msg = e?.message || String(e);
    if (!/does not exist|undefined_column/i.test(msg)) {
        console.error('Migration profile_photo_url→text:', msg);
    }
});

const app = express();
/** Railway / Vercel: um hop de proxy; necessário para cookies Secure e IP correta */
if (process.env.TRUST_PROXY !== 'false') {
    app.set('trust proxy', 1);
}

app.use(
    cors({
        credentials: true,
        origin(origin, cb) {
            if (corsAllowedOrigin(origin)) {
                return cb(null, origin || true);
            }
            cb(null, false);
        }
    })
);
app.use(express.json({ limit: '10mb' }));

app.use(createSessionMiddleware({ secret: SESSION_SECRET, crossSiteSession }));
app.use(agentBearerMiddleware);
app.use(agentScopeGuard);

app.use('/uploads', express.static(UPLOAD_DIR));

registerHealthRoutes(app);

const storage = multer.diskStorage({
    destination(req, file, cb) {
        cb(null, path.join(UPLOAD_DIR, 'profile_pictures'));
    },
    filename(req, file, cb) {
        const uid = req.session.userId || 'anon';
        const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
        cb(null, `${uid}-${Date.now()}-${safe}`);
    }
});
const upload = multer({ storage, limits: { fileSize: 8 * 1024 * 1024 } });

registerAuthRoutes(app);

// --- User data bundle ---
app.get('/api/data', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    await ensureHouseholdForUser(uid);
    await query(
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
    );
    await query(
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
    );
    try {
        await repairUserExpenseSeries(uid, query);
    } catch (e) {
        console.error('repairUserExpenseSeries', uid, e);
    }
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
    ] = await Promise.all([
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
            query(
                `SELECT
                    e.id,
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
                 WHERE ${expensesOnHouseholdAccountsSql(1)}`,
                [uid]
            ),
            query(
                `SELECT
                    g.id,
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
    const userDoc = userDocRes.rows[0] || null;
    const userAccounts = Array.isArray(accRes) ? accRes : accRes.rows || [];
    let userExpensesRaw = expRes.rows;
    const seenRepairGid = new Set();
    let anySeriesRepaired = false;
    for (const row of userExpensesRaw) {
        const gid = row.recurrenceGroupId != null ? String(row.recurrenceGroupId).trim() : '';
        if (!gid || seenRepairGid.has(gid)) continue;
        seenRepairGid.add(gid);
        try {
            if (await repairRecurrenceGroupSchedule(uid, gid)) {
                anySeriesRepaired = true;
            } else if (await consolidateCardSubscriptionRecurrenceGroup(uid, gid)) {
                anySeriesRepaired = true;
            }
        } catch (e) {
            console.error('repairRecurrenceGroupSchedule', gid, e);
        }
    }
    if (anySeriesRepaired) {
        const refreshed = await query(
            `SELECT
                e.id,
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
             WHERE ${expensesOnHouseholdAccountsSql(1)}`,
            [uid]
        );
        userExpensesRaw = refreshed.rows;
        await safeUpsertBalanceSnapshot(uid);
    }
    const userGainsRaw = gainRes.rows;
    const userDebts = debtRes.rows;
    const userDebtUpdatesRaw = debtUpdRes.rows;
    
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

    res.json({
        userProfile: userProfileForPayload,
        userAccounts: userAccountsWithBalance,
        userExpenses,
        userGains,
        cofrinhoBuckets: cofrinhoBundle.cofrinhoBuckets || [],
        cofrinhoApplications: cofrinhoBundle.cofrinhoApplications || [],
        cofrinhoBucketGoals: cofrinhoBundle.cofrinhoBucketGoals || [],
        cofrinhoMonthlyBalances: cofrinhoBundle.cofrinhoMonthlyBalances || [],
        cofrinhoTripPayloadOutflows: Array.isArray(cofrinhoTripPayloadOutflows)
            ? cofrinhoTripPayloadOutflows
            : [],
        userDebts,
        userDebtUpdates,
        expenseSplitRequests,
        userNotifications: Array.isArray(userNotifications) ? userNotifications : [],
        household,
        householdMembers,
        userLifeTasks: Array.isArray(userLifeTasksList) ? userLifeTasksList : [],
        userLifeTaskCategories: Array.isArray(userLifeTaskCategoriesList) ? userLifeTaskCategoriesList : [],
        userLifeProjects: Array.isArray(userLifeProjectsList) ? userLifeProjectsList : [],
        userLifeProjectTags: Array.isArray(userLifeProjectTagsList) ? userLifeProjectTagsList : []
    });
});

app.patch('/api/notifications/read-all', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const kindRaw = req.query?.kind != null ? String(req.query.kind).trim() : '';
        await markNotificationsReadForUser(uid, kindRaw || null);
        res.json({ ok: true });
    } catch (e) {
        console.error('PATCH /api/notifications/read-all', e);
        res.status(500).json({ error: e.message || 'Erro ao marcar notificações' });
    }
});

// --- Histórico de saldo total (snapshots diários) ---
app.get('/api/balance-snapshots', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const days = Math.min(3650, Math.max(1, parseInt(String(req.query.days || '365'), 10) || 365));
        const start = new Date();
        start.setDate(start.getDate() - days);
        start.setHours(0, 0, 0, 0);
        const { rows } = await query(
            `SELECT date, total_balance AS "totalBalance"
             FROM balance_snapshots
             WHERE user_id = $1 AND date >= $2
             ORDER BY date ASC`,
            [uid, start]
        );
        res.json(
            rows.map((r) => ({
                date: r.date.toISOString().slice(0, 10),
                totalBalance: r.totalBalance
            }))
        );
    } catch (e) {
        console.error('GET /api/balance-snapshots', e);
        res.status(500).json({ error: 'Erro ao carregar histórico de saldo' });
    }
});

/** Saldo total (contas de caixa) no período — último estado no intervalo ou antes dele. */
app.get('/api/dashboard/balance', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const fromRaw = String(req.query.from ?? '').trim();
        const toRaw = String(req.query.to ?? '').trim();
        if (!fromRaw || !toRaw) {
            return res.status(400).json({ error: 'Parâmetros from e to são obrigatórios (ISO 8601)' });
        }
        const from = new Date(fromRaw);
        const to = new Date(toRaw);
        const r = await getDashboardBalanceAtPeriodEnd(uid, from, to);
        res.json({
            balance: r.balance,
            source: r.source
        });
    } catch (e) {
        console.error('GET /api/dashboard/balance', e);
        res.status(500).json({ error: 'Erro ao carregar saldo do período' });
    }
});

app.get('/api/dashboard/pending-cash-outs', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const [userDocRes, accRes, expRes] = await Promise.all([
            query(
                `SELECT
                    id,
                    currency,
                    finance_preferences AS "financePreferences",
                    finance_anchor_month AS "financeAnchorMonth",
                    balance_offset AS "balanceOffset"
                 FROM users
                 WHERE id = $1`,
                [uid]
            ),
            queryAccountsForUser(uid),
            query(
                `SELECT
                    e.id,
                    e.account_id AS "accountId",
                    e.category,
                    e.amount,
                    e.description,
                    e.date,
                    e.is_paid AS "isPaid",
                    e.installment_count AS "installmentCount",
                    e.cash_out_confirmed_periods AS "cashOutConfirmedPeriods",
                    e.recurrence_group_id AS "recurrenceGroupId",
                    e.is_fixed AS "isFixed"
                 FROM expenses e
                 WHERE ${expensesOnHouseholdAccountsSql(1)}`,
                [uid]
            )
        ]);
        const userDoc = userDocRes.rows[0] || null;
        const userAccounts = Array.isArray(accRes) ? accRes : accRes.rows || [];
        const userExpenses = expRes.rows.map(normalizeMovement);
        const userProfile = userDoc ? normalizeUserDoc(userSafe(userDoc)) : null;
        const items = buildPendingCashOutItems(userAccounts, userExpenses, userProfile, new Date());
        res.json({ items });
    } catch (e) {
        console.error('GET /api/dashboard/pending-cash-outs', e);
        res.status(500).json({ error: 'Erro ao carregar pagamentos pendentes' });
    }
});

function httpMovementError(message, statusCode = 400) {
    const e = new Error(message);
    e.statusCode = statusCode;
    return e;
}

async function assertTripAccess(userId, tripId) {
    if (!tripId) return;
    const { assertTripAccess: assertTrip } = await import('./trips-repository.js');
    try {
        await assertTrip(userId, tripId);
    } catch (e) {
        throw httpMovementError(e.message || 'Viagem não encontrada', e.statusCode || 404);
    }
}

/** Série formal (`recurrence_group_id`): 1 cobrança por linha — nunca `installment_count` ≥ 2. */
function normalizeMonthlySeriesExpenseFields(row) {
    const gid = row?.recurrenceGroupId ?? row?.recurrence_group_id;
    if (gid == null || String(gid).trim() === '') return;
    row.installmentCount = 1;
    row.recurringMonthly = false;
}

async function normalizeRecurrenceGroupInstallmentCounts(uid, recurrenceGroupId) {
    const gid = String(recurrenceGroupId ?? '').trim();
    if (!gid) return;
    await query(
        `UPDATE expenses e
         SET installment_count = 1, recurring_monthly = false
         WHERE e.user_id = $1 AND e.recurrence_group_id = $2
           AND (e.installment_count IS DISTINCT FROM 1 OR e.recurring_monthly IS TRUE)
           AND lower(trim(e.category)) NOT LIKE 'empr%'
           AND lower(trim(COALESCE(e.subcategory, ''))) NOT LIKE 'empr%'
           AND EXISTS (
             SELECT 1 FROM expenses s
             WHERE s.user_id = e.user_id
               AND s.recurrence_group_id = e.recurrence_group_id
               AND s.id <> e.id
           )`,
        [uid, gid]
    );
}

function expensePayloadFromBody(body, uid) {
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw httpMovementError('Valor inválido');
    const accountId = String(body.accountId ?? '').trim();
    if (!accountId) throw httpMovementError('Conta obrigatória');
    const category = String(body.category ?? '').trim();
    if (!category) throw httpMovementError('Categoria obrigatória');
    const description = String(body.description ?? '').trim();
    if (!description) throw httpMovementError('Descrição obrigatória');
    let subcategory = body.subcategory;
    if (subcategory == null || subcategory === '') subcategory = null;
    else subcategory = String(subcategory).trim() || null;

    const date = new Date(parseClientDate(body));
    if (Number.isNaN(date.getTime())) throw httpMovementError('Data inválida');

    let installmentCount = null;
    if (body.installmentCount != null && body.installmentCount !== '') {
        const n = parseInt(String(body.installmentCount), 10);
        if (Number.isFinite(n) && n >= 1) installmentCount = n;
    }
    const recurringMonthly =
        body && 'recurringMonthly' in body
            ? body.recurringMonthly === true || body.recurringMonthly === 'true'
            : false;

    const isFixed =
        body && 'isFixed' in body
            ? body.isFixed === true ||
              body.isFixed === 'true' ||
              body.isFixed === 1 ||
              body.isFixed === '1'
            : false;

    const out = {
        userId: uid,
        accountId,
        category,
        subcategory,
        amount,
        description,
        date,
        isPaid: Boolean(body.isPaid),
        isCofrinho: Boolean(body.isCofrinho),
        installmentCount,
        recurringMonthly,
        isFixed
    };
    if (body && 'cashOutConfirmedPeriods' in body) {
        if (body.cashOutConfirmedPeriods == null || body.cashOutConfirmedPeriods === '') {
            out.cashOutConfirmedPeriods = null;
        } else {
            out.cashOutConfirmedPeriods =
                typeof body.cashOutConfirmedPeriods === 'string'
                    ? body.cashOutConfirmedPeriods
                    : JSON.stringify(body.cashOutConfirmedPeriods);
        }
    }
    if (body && 'cashOutPaidOn' in body) {
        if (body.cashOutPaidOn == null || body.cashOutPaidOn === '') {
            out.cashOutPaidOn = '{}';
        } else {
            out.cashOutPaidOn =
                typeof body.cashOutPaidOn === 'string'
                    ? body.cashOutPaidOn
                    : JSON.stringify(body.cashOutPaidOn);
        }
    }
    if (body && 'tripId' in body) {
        const raw = body.tripId;
        out.tripId = raw == null || raw === '' ? null : String(raw).trim();
    }
    if (body && 'tripExpenseId' in body) {
        const raw = body.tripExpenseId;
        out.tripExpenseId = raw == null || raw === '' ? null : String(raw).trim();
    }
    if (body && 'paidFromCofrinho' in body) {
        const raw = body.paidFromCofrinho ?? body.paid_from_cofrinho;
        out.paidFromCofrinho =
            raw === true || raw === 'true' || raw === 1 || raw === '1';
    } else {
        out.paidFromCofrinho = false;
    }

    if (category === COFRINHO_CATEGORY) {
        out.isCofrinho = true;
    }
    if (category === 'Viagens' && out.paidFromCofrinho) {
        out.isCofrinho = false;
    }
    const rawExt = body?.externalRef ?? body?.external_ref;
    if (rawExt != null && String(rawExt).trim()) out.externalRef = String(rawExt).trim();
    const rawReceipt = body?.receiptUrl ?? body?.receipt_url;
    if (rawReceipt != null && String(rawReceipt).trim()) out.receiptUrl = String(rawReceipt).trim();
    if (body?.recurrenceGroupId != null && String(body.recurrenceGroupId).trim() !== '') {
        out.recurrenceGroupId = String(body.recurrenceGroupId).trim();
    }
    normalizeMonthlySeriesExpenseFields(out);
    return out;
}

/**
 * Datas (meio-dia local) do mês da transação até dezembro do mesmo ano, respeitando dia do mês.
 */
function monthDatesThroughDecemberSameYear(baseDate) {
    const d0 = new Date(baseDate);
    if (Number.isNaN(d0.getTime())) return [];
    const year = d0.getFullYear();
    const startMonth = d0.getMonth();
    const dayWanted = d0.getDate();
    const out = [];
    for (let m = startMonth; m <= 11; m++) {
        const lastDay = new Date(year, m + 1, 0).getDate();
        const day = Math.min(dayWanted, lastDay);
        out.push(new Date(year, m, day, 12, 0, 0, 0));
    }
    return out;
}

function parseOptionalSeriesEndDate(body) {
    const raw = body?.seriesEndDate ?? body?.series_end_date;
    if (raw == null || raw === '') return null;
    const d = new Date(typeof raw === 'string' && !raw.includes('T') ? `${String(raw).trim()}T12:00:00` : raw);
    return Number.isNaN(d.getTime()) ? null : d;
}

function monthDatesFromStartThroughEnd(startDate, endDate) {
    const d0 = startDate instanceof Date ? startDate : new Date(startDate);
    const dEnd = endDate instanceof Date ? endDate : new Date(endDate);
    if (Number.isNaN(d0.getTime()) || Number.isNaN(dEnd.getTime())) return [];
    if (dEnd.getTime() < d0.getTime()) return [];
    const dayWanted = d0.getDate();
    const out = [];
    let y = d0.getFullYear();
    let m = d0.getMonth();
    const endT = dEnd.getTime();
    for (let guard = 0; guard < 120; guard += 1) {
        const lastDay = new Date(y, m + 1, 0).getDate();
        const day = Math.min(dayWanted, lastDay);
        const d = new Date(y, m, day, 12, 0, 0, 0);
        if (d.getTime() > endT) break;
        out.push(d);
        m += 1;
        if (m > 11) {
            m = 0;
            y += 1;
        }
    }
    return out;
}

function monthDatesForExpenseSeries(baseDate, seriesEndDate) {
    if (!seriesEndDate) {
        return monthDatesThroughDecemberSameYear(baseDate);
    }
    return monthDatesFromStartThroughEnd(baseDate, seriesEndDate);
}

function calendarDayKeyFromDbDate(raw) {
    if (!raw) return '';
    const s = raw instanceof Date ? raw.toISOString() : String(raw);
    return s.slice(0, 10);
}

function mergeCashOutConfirmedPeriodsFromRows(rows) {
    const keys = new Set();
    for (const r of rows || []) {
        const raw = r.cashOutConfirmedPeriods ?? r.cash_out_confirmed_periods;
        if (raw == null || raw === '') continue;
        let arr = raw;
        if (typeof raw === 'string') {
            try {
                arr = JSON.parse(raw);
            } catch {
                continue;
            }
        }
        if (!Array.isArray(arr)) continue;
        for (const k of arr) {
            const s = String(k ?? '').trim();
            if (s) keys.add(s);
        }
    }
    return keys.size ? JSON.stringify([...keys]) : null;
}

/** Série mensal (N linhas) → um lançamento com `installment_count` (vencimentos automáticos). */
async function consolidateRecurrenceGroupToInstallmentContract(uid, groupId, keepExpenseId, data) {
    const nInst = Math.min(99, Math.max(2, parseInt(String(data.installmentCount ?? '2'), 10) || 2));
    const { rows: peers } = await query(
        `SELECT id, date, amount, cash_out_confirmed_periods AS "cashOutConfirmedPeriods"
         FROM expenses
         WHERE user_id = $1 AND recurrence_group_id = $2
         ORDER BY date ASC`,
        [uid, groupId]
    );
    if (!peers.length) return;
    const startDate = peers[0].date;
    const keepId = peers.some((p) => p.id === keepExpenseId) ? keepExpenseId : peers[0].id;
    const mergedCash = mergeCashOutConfirmedPeriodsFromRows(peers);
    const peerMonthly = Number(peers[0].amount) || 0;
    let totalAmount = Number(data.amount) || 0;
    if (nInst >= 2 && peerMonthly > 0) {
        if (totalAmount <= peerMonthly * 1.001) {
            totalAmount = peerMonthly * nInst;
        } else if (totalAmount > 0 && totalAmount < peerMonthly * nInst * 0.75) {
            totalAmount = totalAmount * nInst;
        }
    }
    if (peers.length > 1) {
        await query(
            `DELETE FROM expenses
             WHERE user_id = $1 AND recurrence_group_id = $2 AND id <> $3`,
            [uid, groupId, keepId]
        );
    }
    await query(
        `UPDATE expenses
         SET installment_count = $1,
             date = $2,
             recurrence_group_id = NULL,
             recurring_monthly = false,
             cash_out_confirmed_periods = COALESCE($3, cash_out_confirmed_periods),
             account_id = $4,
             category = $5,
             subcategory = $6,
             amount = $7,
             description = $8,
             is_cofrinho = $9,
             is_fixed = $10
         WHERE user_id = $11 AND id = $12`,
        [
            nInst,
            startDate,
            mergedCash,
            data.accountId,
            data.category,
            data.subcategory ?? null,
            totalAmount,
            data.description,
            data.isCofrinho ?? false,
            data.isFixed ?? false,
            uid,
            keepId
        ]
    );
}

async function consolidateLegacySeriesToInstallmentContract(uid, existing, keepExpenseId, data) {
    const nInst = Math.min(99, Math.max(2, parseInt(String(data.installmentCount ?? '2'), 10) || 2));
    const existingFixed =
        existing.isFixed === true ||
        existing.isFixed === 'true' ||
        existing.isFixed === 1 ||
        existing.isFixed === '1';
    const { rows: peers } = await query(
        `SELECT id, date, amount, cash_out_confirmed_periods AS "cashOutConfirmedPeriods"
         FROM expenses
         WHERE user_id = $1
           AND description = $2
           AND category = $3
           AND COALESCE(subcategory, '') = $4
           AND account_id = $5
           AND is_fixed = $6
           AND COALESCE(installment_count, 1) = 1
           AND recurrence_group_id IS NULL
         ORDER BY date ASC`,
        [
            uid,
            existing.description,
            existing.category,
            existing.subcategory ?? '',
            existing.accountId,
            existingFixed
        ]
    );
    if (peers.length <= 1) {
        if (peers.length === 1) {
            await query(
                `UPDATE expenses
                 SET installment_count = $1, recurrence_group_id = NULL, recurring_monthly = false
                 WHERE user_id = $2 AND id = $3`,
                [nInst, uid, peers[0].id]
            );
        }
        return;
    }
    const startDate = peers[0].date;
    const keepId = peers.some((p) => p.id === keepExpenseId) ? keepExpenseId : peers[0].id;
    const mergedCash = mergeCashOutConfirmedPeriodsFromRows(peers);
    const peerMonthly = Number(peers[0].amount) || 0;
    let totalAmount = Number(data.amount) || 0;
    if (nInst >= 2 && peerMonthly > 0) {
        if (totalAmount <= peerMonthly * 1.001) {
            totalAmount = peerMonthly * nInst;
        } else if (totalAmount > 0 && totalAmount < peerMonthly * nInst * 0.75) {
            totalAmount = totalAmount * nInst;
        }
    }
    await query(
        `DELETE FROM expenses
         WHERE user_id = $1
           AND description = $2
           AND category = $3
           AND COALESCE(subcategory, '') = $4
           AND account_id = $5
           AND is_fixed = $6
           AND COALESCE(installment_count, 1) = 1
           AND recurrence_group_id IS NULL
           AND id <> $7`,
        [
            uid,
            existing.description,
            existing.category,
            existing.subcategory ?? '',
            existing.accountId,
            existingFixed,
            keepId
        ]
    );
    await query(
        `UPDATE expenses
         SET installment_count = $1,
             date = $2,
             recurrence_group_id = NULL,
             recurring_monthly = false,
             cash_out_confirmed_periods = COALESCE($3, cash_out_confirmed_periods),
             account_id = $4,
             category = $5,
             subcategory = $6,
             amount = $7,
             description = $8,
             is_cofrinho = $9,
             is_fixed = $10
         WHERE user_id = $11 AND id = $12`,
        [
            nInst,
            startDate,
            mergedCash,
            data.accountId,
            data.category,
            data.subcategory ?? null,
            totalAmount,
            data.description,
            data.isCofrinho ?? false,
            data.isFixed ?? false,
            uid,
            keepId
        ]
    );
}

/** Corrige mês fantasma / falta no fim da série formal (ex. Bruna: remove 2025, cria dez/2026). */
async function repairRecurrenceGroupSchedule(uid, recurrenceGroupId) {
    const gid = String(recurrenceGroupId ?? '').trim();
    if (!gid) return false;
    const { rows: siblings } = await query(
        `SELECT
            id,
            user_id AS "userId",
            account_id AS "accountId",
            category,
            subcategory,
            amount,
            description,
            date,
            is_paid AS "isPaid",
            is_cofrinho AS "isCofrinho",
            is_fixed AS "isFixed",
            recurrence_group_id AS "recurrenceGroupId"
         FROM expenses
         WHERE user_id = $1 AND recurrence_group_id = $2
         ORDER BY date`,
        [uid, gid]
    );
    if (!recurrenceSeriesNeedsRepair(siblings)) return false;

    const plan = reconcileRecurrenceSeriesPeersForDisplay(siblings);
    const keepIds = new Set();
    for (const row of plan) {
        if (!row.synthetic && row.expense?.id) keepIds.add(String(row.expense.id));
    }
    for (const row of siblings) {
        if (!keepIds.has(String(row.id))) {
            await query(`DELETE FROM expenses WHERE user_id = $1 AND id = $2`, [uid, row.id]);
        }
    }

    const template = siblings.find((s) => keepIds.has(String(s.id))) ?? siblings[0];
    for (const row of plan) {
        if (!row.synthetic) continue;
        const exp = row.expense;
        const refOnly = await referenceOnlyForUserMovement(uid, exp.date);
        const expenseId = crypto.randomUUID();
        await query(
            `INSERT INTO expenses (
                id, user_id, account_id, category, subcategory, amount, description,
                date, created_at, is_paid, is_cofrinho, installment_count,
                recurring_monthly, recurrence_group_id, is_fixed, reference_only
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now(),$9,$10,1,$11,$12,$13,$14)`,
            [
                expenseId,
                uid,
                template.accountId,
                template.category,
                template.subcategory,
                template.amount,
                template.description,
                exp.date,
                false,
                template.isCofrinho ?? false,
                false,
                gid,
                template.isFixed ?? false,
                refOnly
            ]
        );
    }
    return true;
}

/** Série 1×/mês no cartão (assinatura) → um lançamento `recurring_monthly` infinito. */
async function consolidateCardSubscriptionRecurrenceGroup(uid, recurrenceGroupId) {
    const gid = String(recurrenceGroupId ?? '').trim();
    if (!gid) return false;
    const { rows: siblings } = await query(
        `SELECT
            id,
            user_id AS "userId",
            account_id AS "accountId",
            category,
            subcategory,
            amount,
            description,
            date,
            installment_count AS "installmentCount",
            recurring_monthly AS "recurringMonthly",
            recurrence_group_id AS "recurrenceGroupId",
            is_fixed AS "isFixed"
         FROM expenses
         WHERE user_id = $1 AND recurrence_group_id = $2
         ORDER BY date`,
        [uid, gid]
    );
    if (siblings.length < 2) return false;
    if (recurrenceSeriesNeedsRepair(siblings)) return false;

    const account = await fetchAccountByIdForUser(uid, siblings[0].accountId);
    if (!account || !isCreditCardType(account.type)) return false;
    if (!siblings.every((s) => isCardFaturaLinkedSubscription(s))) return false;
    if (
        siblings.some((s) => {
            const n = Math.max(1, parseInt(String(s.installmentCount ?? '1'), 10) || 1);
            return n >= 2;
        })
    ) {
        return false;
    }

    const keep =
        [...siblings].sort(
            (a, b) => movementCivilDate(a.date).getTime() - movementCivilDate(b.date).getTime()
        )[0] ?? siblings[0];
    await consolidateRecurrenceGroupToRecurringMonthly(uid, gid, keep.id, keep.date);
    return true;
}

/** Série «um mês por linha» → um template `recurring_monthly` (aluguel / conta fixa). */
async function consolidateRecurrenceGroupToRecurringMonthly(uid, recurrenceGroupId, keepId, anchorDate) {
    const gid = String(recurrenceGroupId ?? '').trim();
    const keep = String(keepId ?? '').trim();
    if (!gid || !keep) return;
    const { rows: siblings } = await query(
        `SELECT
            id,
            date,
            is_paid AS "isPaid",
            cash_out_confirmed_periods AS "cashOutConfirmedPeriods"
         FROM expenses
         WHERE user_id = $1 AND recurrence_group_id = $2
         ORDER BY date`,
        [uid, gid]
    );
    if (siblings.length < 1) return;
    if (siblings.length < 2) {
        await query(
            `UPDATE expenses
             SET recurrence_group_id = NULL,
                 recurring_monthly = true,
                 installment_count = 1,
                 date = COALESCE($1, date)
             WHERE user_id = $2 AND id = $3`,
            [movementCivilDate(anchorDate), uid, keep]
        );
        return;
    }

    const confirmed = new Set();
    let anchor = movementCivilDate(anchorDate);
    const civilPeers = siblings
        .map((row) => movementCivilDate(row.date))
        .filter((d) => !Number.isNaN(d.getTime()));
    if (Number.isNaN(anchor.getTime()) && civilPeers.length > 0) {
        const byYear = new Map();
        for (const d of civilPeers) {
            const y = d.getFullYear();
            byYear.set(y, (byYear.get(y) || 0) + 1);
        }
        let bestYear = civilPeers[0].getFullYear();
        let bestCount = 0;
        for (const [y, c] of byYear) {
            if (c > bestCount) {
                bestCount = c;
                bestYear = y;
            }
        }
        const inBestYear = civilPeers.filter((d) => d.getFullYear() === bestYear).sort((a, b) => a - b);
        anchor = inBestYear[0] ?? civilPeers.sort((a, b) => a - b)[0];
    }
    if (Number.isNaN(anchor.getTime())) anchor = new Date();

    for (const row of siblings) {
        if (row.isPaid === true) {
            const d = movementCivilDate(row.date);
            if (!Number.isNaN(d.getTime())) {
                confirmed.add(calendarDayKeyFromDate(d));
                confirmed.add(monthKeyFromDate(d));
            }
        }
        const raw = row.cashOutConfirmedPeriods;
        if (raw == null || raw === '') continue;
        try {
            const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (!Array.isArray(arr)) continue;
            for (const k of arr) {
                const s = String(k ?? '').trim();
                if (s) confirmed.add(s);
            }
        } catch {
            /* ignore */
        }
    }
    const cashJson = confirmed.size > 0 ? JSON.stringify([...confirmed].sort()) : null;

    await query(
        `DELETE FROM expenses
         WHERE user_id = $1 AND recurrence_group_id = $2 AND id <> $3`,
        [uid, gid, keep]
    );
    await query(
        `UPDATE expenses
         SET recurrence_group_id = NULL,
             recurring_monthly = true,
             installment_count = 1,
             cash_out_confirmed_periods = COALESCE($1, cash_out_confirmed_periods),
             date = $2
         WHERE user_id = $3 AND id = $4`,
        [cashJson, anchor, uid, keep]
    );
}

/**
 * Encurta (DELETE) ou estende (INSERT) meses da série formal até `seriesEnd`.
 */
async function syncRecurrenceGroupToSeriesEnd(
    uid,
    recurrenceGroupId,
    seriesEnd,
    template,
    recurrenceScope,
    anchorDate
) {
    if (!seriesEnd || !recurrenceGroupId || !template) return;

    const { rows: peersBefore } = await query(
        `SELECT id, date FROM expenses
         WHERE user_id = $1 AND recurrence_group_id = $2
         ORDER BY date ASC`,
        [uid, recurrenceGroupId]
    );
    if (!peersBefore.length) return;

    const startRaw = peersBefore[0].date;
    const startD = new Date(
        typeof startRaw === 'string' && !String(startRaw).includes('T')
            ? `${String(startRaw).trim().slice(0, 10)}T12:00:00`
            : startRaw
    );
    if (Number.isNaN(startD.getTime())) return;

    await query(
        `DELETE FROM expenses
         WHERE user_id = $1
           AND recurrence_group_id = $2
           AND date > $3`,
        [uid, recurrenceGroupId, seriesEnd]
    );

    const { rows: peers } = await query(
        `SELECT date FROM expenses
         WHERE user_id = $1 AND recurrence_group_id = $2`,
        [uid, recurrenceGroupId]
    );
    const existing = new Set(peers.map((p) => calendarDayKeyFromDbDate(p.date)));

    const monthDates = monthDatesFromStartThroughEnd(startD, seriesEnd);
    const anchorT = anchorDate instanceof Date && !Number.isNaN(anchorDate.getTime()) ? anchorDate.getTime() : null;

    for (const d of monthDates) {
        const key = d.toISOString().slice(0, 10);
        if (existing.has(key)) continue;
        if (recurrenceScope === 'future' && anchorT != null && d.getTime() < anchorT) continue;

        const refOnly = await referenceOnlyForUserMovement(uid, d);
        await query(
            `INSERT INTO expenses (
                id, user_id, account_id, category, subcategory, amount, description,
                date, is_paid, is_cofrinho, installment_count, recurring_monthly,
                cash_out_confirmed_periods, recurrence_group_id, is_fixed, reference_only
             ) VALUES (
                $1,$2,$3,$4,$5,$6,$7,
                $8,$9,$10,$11,$12,
                $13,$14,$15,$16
             )`,
            [
                crypto.randomUUID(),
                uid,
                template.accountId,
                template.category,
                template.subcategory ?? null,
                template.amount,
                template.description,
                d,
                false,
                template.isCofrinho ?? false,
                null,
                false,
                null,
                recurrenceGroupId,
                template.isFixed ?? false,
                refOnly
            ]
        );
    }
}

function bodyWantsRecurring(body) {
    const v = body?.isRecurring;
    if (v === true || v === 1) return true;
    if (typeof v === 'string') {
        const s = v.trim().toLowerCase();
        return s === 'true' || s === '1' || s === 'yes';
    }
    return false;
}

/** Confirma recorrência mesmo se o body JSON perder `isRecurring` (proxy/cache/extensão). */
function queryWantsRecurring(req) {
    const q = req.query?.recurring;
    if (q === undefined || q === null) return false;
    const s = String(q).trim().toLowerCase();
    return s === '1' || s === 'true' || s === 'yes';
}

function bodyWantsExpenseRecurring(body) {
    const v = body?.recurringMonthly;
    return v === true || v === 'true';
}

/** Série «um lançamento por mês» (até fim) — não é aluguel contínuo (1 template recorrente). */
function wantsExpandedExpenseMonthlySeries(req, body) {
    if (parseOptionalSeriesEndDate(body)) return true;
    if (queryWantsRecurring(req)) return true;
    return false;
}

function parseRecurrenceEditScope(body) {
    const s = String(body?.recurrenceEditScope ?? 'one').trim().toLowerCase();
    if (s === 'all') return 'all';
    if (s === 'future' || s === 'following' || s === 'this_and_future') return 'future';
    return 'one';
}

function gainPayloadFromBody(body, uid) {
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw httpMovementError('Valor inválido');
    const accountId = String(body.accountId ?? '').trim();
    if (!accountId) throw httpMovementError('Conta obrigatória');
    const category = String(body.category ?? '').trim();
    if (!category) throw httpMovementError('Categoria obrigatória');
    const description = String(body.description ?? '').trim();
    if (!description) throw httpMovementError('Descrição obrigatória');
    let subcategory = body.subcategory;
    if (subcategory == null || subcategory === '') subcategory = null;
    else subcategory = String(subcategory).trim() || null;

    const date = new Date(parseClientDate(body));
    if (Number.isNaN(date.getTime())) throw httpMovementError('Data inválida');

    let recurrenceGroupId = null;
    if (body.recurrenceGroupId != null && String(body.recurrenceGroupId).trim() !== '') {
        recurrenceGroupId = String(body.recurrenceGroupId).trim();
    }

    let relatedExpenseId = null;
    if (body.relatedExpenseId != null && String(body.relatedExpenseId).trim() !== '') {
        relatedExpenseId = String(body.relatedExpenseId).trim();
    }

    const out = {
        userId: uid,
        accountId,
        category,
        subcategory,
        amount,
        description,
        date,
        isPaid: Boolean(body.isPaid),
        recurrenceGroupId,
        relatedExpenseId
    };
    const rawExt = body?.externalRef ?? body?.external_ref;
    if (rawExt != null && String(rawExt).trim()) out.externalRef = String(rawExt).trim();
    const rawReceipt = body?.receiptUrl ?? body?.receipt_url;
    if (rawReceipt != null && String(rawReceipt).trim()) out.receiptUrl = String(rawReceipt).trim();
    return out;
}

async function assertAccountBelongsToUser(accountId, uid) {
    try {
        await assertAccountAccessible(accountId, uid);
    } catch (e) {
        throw httpMovementError(e.message || 'Conta não encontrada ou inválida');
    }
}

const DEBT_COLOR_KEYS_ALLOWED = new Set([
    'wine',
    'red',
    'rose',
    'orange',
    'amber',
    'gold',
    'lime',
    'emerald',
    'teal',
    'cyan',
    'sky',
    'blue',
    'indigo',
    'violet',
    'purple',
    'magenta',
    'fuchsia',
    'pink',
    'brown',
    'slate'
]);

function parseDebtColorKey(raw, fallback = 'wine') {
    let colorKey = String(raw ?? fallback).trim().toLowerCase();
    if (!DEBT_COLOR_KEYS_ALLOWED.has(colorKey)) colorKey = fallback;
    return colorKey;
}

function parseDebtInitialAmount(raw) {
    if (raw == null || raw === '') return null;
    const initialAmount = Number(raw);
    if (!Number.isFinite(initialAmount) || initialAmount < 0) {
        throw httpMovementError('Valor inicial inválido');
    }
    return initialAmount;
}

function parseDebtLastOfferDiscount(raw) {
    if (raw == null || raw === '') return null;
    const lastOfferDiscountPercent = Number(raw);
    if (
        !Number.isFinite(lastOfferDiscountPercent) ||
        lastOfferDiscountPercent < 0 ||
        lastOfferDiscountPercent > 100
    ) {
        throw httpMovementError('Desconto da oferta inválido (use 0 a 100)');
    }
    return lastOfferDiscountPercent;
}

/** Criação: todos os campos obrigatórios no body. */
function debtPayloadFromBody(body, uid) {
    const company = String(body.company ?? '').trim();
    if (!company) throw httpMovementError('Empresa obrigatória');
    let notes = body.notes;
    if (notes == null || notes === '') notes = null;
    else notes = String(notes);
    const isClosed = Boolean(body.isClosed);
    const colorKey = parseDebtColorKey(body.colorKey, 'wine');
    const initialAmount = parseDebtInitialAmount(body.initialAmount);
    const lastOfferDiscountPercent = parseDebtLastOfferDiscount(body.lastOfferDiscountPercent);
    return {
        userId: uid,
        company,
        notes,
        isClosed,
        colorKey,
        initialAmount,
        lastOfferDiscountPercent
    };
}

/** Atualização: mescla com registro existente (ex.: só `colorKey` no body). */
function mergeDebtPayloadFromBody(body, uid, existing) {
    const company =
        body.company !== undefined
            ? String(body.company ?? '').trim() || existing.company
            : existing.company;
    if (!company) throw httpMovementError('Empresa obrigatória');

    let notes = existing.notes ?? null;
    if (body.notes !== undefined) {
        if (body.notes == null || body.notes === '') notes = null;
        else notes = String(body.notes);
    }

    const isClosed =
        body.isClosed !== undefined ? Boolean(body.isClosed) : Boolean(existing.isClosed);

    const colorKey =
        body.colorKey !== undefined
            ? parseDebtColorKey(body.colorKey, existing.colorKey || 'wine')
            : parseDebtColorKey(existing.colorKey, 'wine');

    const initialAmount =
        body.initialAmount !== undefined
            ? parseDebtInitialAmount(body.initialAmount)
            : existing.initialAmount ?? null;

    const lastOfferDiscountPercent =
        body.lastOfferDiscountPercent !== undefined
            ? parseDebtLastOfferDiscount(body.lastOfferDiscountPercent)
            : existing.lastOfferDiscountPercent ?? null;

    return {
        userId: uid,
        company,
        notes,
        isClosed,
        colorKey,
        initialAmount,
        lastOfferDiscountPercent
    };
}

function debtUpdatePayloadFromBody(body, uid) {
    const debtId = String(body.debtId ?? '').trim();
    if (!debtId) throw httpMovementError('debtId obrigatório');
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount < 0) throw httpMovementError('Valor inválido');
    const date = new Date(parseClientDate(body));
    if (Number.isNaN(date.getTime())) throw httpMovementError('Data inválida');
    let description = body.description;
    if (description == null || description === '') description = null;
    else description = String(description).trim() || null;
    return { userId: uid, debtId, amount, date, description };
}

// --- Despesas e ganhos (payload só com campos do Prisma; evita 500 por campos extras ou tipos inválidos) ---
app.post('/api/expenses', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        let splitRequestBind = null;
        let splitRequestRow = null;
        let splitAlreadyAccepted = false;
        /** Parcelas da despesa de origem (só usado no fluxo com splitRequestId). */
        let srcInstallmentCountForSplit = 1;
        /** Data da compra original (espelho no destinatário quando splitRequestId). */
        let srcDateForSplit = null;
        let splitDebugGid = '';
        let splitDebugSeriesCount = 0;
        let splitDebugNFromSrc = 1;
        let splitDebugPerMonthAmount = 0;
        let splitMonthlySeriesMirror = false;
        if (req.body?.splitRequestId) {
            const srId = String(req.body.splitRequestId).trim();
            const { rows: srRows } = await query(
                `SELECT
                    id,
                    source_expense_id AS "sourceExpenseId",
                    requester_user_id AS "requesterUserId",
                    recipient_user_id AS "recipientUserId",
                    amount,
                    requester_credit_account_id AS "requesterCreditAccountId",
                    COALESCE(split_scope, 'FULL_EXPENSE') AS "splitScope",
                    target_installment_index AS "targetInstallmentIndex",
                    target_period_key AS "targetPeriodKey",
                    COALESCE(is_settled, false) AS "isSettled",
                    status,
                    sender_proof_url AS "senderProofUrl",
                    created_gain_id AS "createdGainId",
                    source_installment_count AS "sourceInstallmentCount",
                    created_at AS "createdAt",
                    updated_at AS "updatedAt"
                 FROM expense_split_requests
                 WHERE id = $1 AND recipient_user_id = $2`,
                [srId, uid]
            );
            const sr = srRows[0] || null;
            if (!sr) throw httpMovementError('Solicitação de rateio inválida');
            const st = String(sr.status ?? '').toUpperCase();
            if (st === 'ACCEPTED') {
                // Compatibilidade: fluxo antigo aceitava antes de criar a saída.
                splitAlreadyAccepted = true;
            } else if (st !== 'PENDING') {
                throw httpMovementError(`Solicitação de rateio não pode ser usada (status: ${st || '—'})`);
            }
            if (!splitAlreadyAccepted && !sr.requesterCreditAccountId) {
                throw httpMovementError('Conta de estorno não configurada nesta solicitação');
            }
            const { rows: dupRows } = await query(
                `SELECT id FROM expenses WHERE split_request_id = $1 LIMIT 1`,
                [srId]
            );
            if (dupRows[0]) throw httpMovementError('Esta divisão já foi registrada como saída');
            const { rows: splitSrcRows } = await query(
                `SELECT
                    COALESCE(e.installment_count, 1) AS n,
                    e.date,
                    e.recurrence_group_id AS "recurrenceGroupId",
                    e.account_id AS "accountId",
                    a.type AS "accountType",
                    a.close_day AS "closeDay",
                    a.due_day AS "dueDay"
                 FROM expenses e
                 JOIN accounts a ON a.id = e.account_id AND a.user_id = e.user_id
                 WHERE e.id = $1 AND e.user_id = $2
                 LIMIT 1`,
                [sr.sourceExpenseId, sr.requesterUserId]
            );
            const splitSrcRow = splitSrcRows[0] || null;
            srcInstallmentCountForSplit = Math.max(
                1,
                parseInt(String(splitSrcRow?.n ?? '1'), 10) || 1
            );
            const srStoredN = parseInt(String(sr?.sourceInstallmentCount ?? ''), 10);
            if (Number.isFinite(srStoredN) && srStoredN >= 2 && srStoredN <= 99) {
                srcInstallmentCountForSplit = Math.max(
                    srcInstallmentCountForSplit,
                    srStoredN
                );
            }
            const gidSrc = splitSrcRow?.recurrenceGroupId
                ? String(splitSrcRow.recurrenceGroupId).trim()
                : '';
            if (gidSrc) {
                const { rows: serRows } = await query(
                    `SELECT COUNT(*)::int AS c FROM expenses
                     WHERE user_id = $1 AND recurrence_group_id = $2`,
                    [sr.requesterUserId, gidSrc]
                );
                const nc = Math.max(1, parseInt(String(serRows[0]?.c ?? '1'), 10) || 1);
                splitDebugGid = gidSrc;
                splitDebugSeriesCount = nc;
                if (nc >= 2) {
                    srcInstallmentCountForSplit = Math.max(srcInstallmentCountForSplit, nc);
                }
            }
            const srcDateRaw = splitSrcRow?.date;
            if (srcDateRaw != null) {
                const sd = srcDateRaw instanceof Date ? srcDateRaw : new Date(srcDateRaw);
                if (!Number.isNaN(sd.getTime())) {
                    // Regra: em cartão, a "data" a espelhar no destinatário deve ser o vencimento da 1ª parcela;
                    // em conta/PIX, mantém a data do lançamento (normalmente já é a 1ª parcela/contrato).
                    const srcAccType = String(splitSrcRow?.accountType ?? '');
                    if (srcAccType === 'cartao_credito' && srcInstallmentCountForSplit >= 2) {
                        const dueDates = getInstallmentDueDates(
                            sd,
                            srcInstallmentCountForSplit,
                            splitSrcRow?.closeDay,
                            splitSrcRow?.dueDay
                        );
                        const firstDue = dueDates?.[0];
                        if (firstDue && !Number.isNaN(new Date(firstDue).getTime())) {
                            srcDateForSplit = new Date(firstDue).toISOString();
                            req.body.date = srcDateForSplit;
                        } else {
                            srcDateForSplit = sd.toISOString();
                            req.body.date = srcDateForSplit;
                        }
                    } else {
                        srcDateForSplit = sd.toISOString();
                        req.body.date = srcDateForSplit;
                    }
                }
            }
            const splitScopeForMirror = String(sr.splitScope ?? 'FULL_EXPENSE')
                .trim()
                .toUpperCase();
            if (splitScopeForMirror !== 'INSTALLMENT' && srcInstallmentCountForSplit < 2) {
                const bodyMirrorN = parseInt(
                    String(req.body?.mirrorInstallmentCount ?? req.body?.sourceInstallmentCount ?? ''),
                    10
                );
                if (Number.isFinite(bodyMirrorN) && bodyMirrorN >= 2 && bodyMirrorN <= 99) {
                    const { rows: srcAccRows } = await query(
                        `SELECT a.type
                         FROM expenses e
                         JOIN accounts a ON a.id = e.account_id AND a.user_id = e.user_id
                         WHERE e.id = $1 AND e.user_id = $2
                         LIMIT 1`,
                        [sr.sourceExpenseId, sr.requesterUserId]
                    );
                    const srcPayType = String(srcAccRows[0]?.type ?? '');
                    // Cartão: data da 1ª fatura já corrigida acima. Conta/PIX: empréstimo parcelado
                    // (installment_count por vezes não persiste na origem) — a UI envia mirrorInstallmentCount.
                    if (
                        srcPayType === 'cartao_credito' ||
                        (srcPayType && srcPayType !== 'cartao_debito')
                    ) {
                        srcInstallmentCountForSplit = bodyMirrorN;
                    }
                }
            }
            // Em série mensal, cada linha tem installment_count=1: o valor do pedido é a «parte do outro»
            // **naquele mês**. Um único registo com N parcelas em conta/cartão usa `amount` = total do
            // contrato; a parcela exibida é amount/N — por isso aqui acumulamos o total (N × parte mensal).
            const nFromSrcRow = Math.max(1, parseInt(String(splitSrcRow?.n ?? '1'), 10) || 1);
            splitDebugNFromSrc = nFromSrcRow;
            splitDebugPerMonthAmount = Number(sr.amount) || 0;
            splitMonthlySeriesMirror =
                splitScopeForMirror === 'FULL_EXPENSE' &&
                nFromSrcRow < 2 &&
                Boolean(String(gidSrc || '').trim()) &&
                splitDebugSeriesCount >= 2;
            let splitRecipientTotalAmount = Number(sr.amount) || 0;
            if (
                !splitMonthlySeriesMirror &&
                splitScopeForMirror === 'FULL_EXPENSE' &&
                srcInstallmentCountForSplit >= 2 &&
                nFromSrcRow < 2 &&
                gidSrc
            ) {
                splitRecipientTotalAmount = splitRecipientTotalAmount * srcInstallmentCountForSplit;
            }
            req.body.amount = splitRecipientTotalAmount;
            req.body.recurringMonthly = false;
            splitRequestBind = srId;
            splitRequestRow = sr;
        }

        const base = expensePayloadFromBody(req.body, uid);
        await assertAccountBelongsToUser(base.accountId, uid);

        if (splitRequestBind) {
            base.splitRequestId = splitRequestBind;
            base.recurrenceGroupId = null;
            base.recurringMonthly = false;
            // Identificação visual na lista de saídas do destinatário.
            // Evita duplicar prefixo em reenvios/fluxos antigos.
            const desc = String(base.description ?? '').trim();
            if (desc && !/^divis[aã]o\s+—\s+/i.test(desc)) {
                base.description = `Divisão — ${desc}`;
            }
            const splitScope = String(splitRequestRow.splitScope ?? 'FULL_EXPENSE')
                .trim()
                .toUpperCase();
            if (splitScope === 'INSTALLMENT') {
                base.installmentCount = 1;
            } else if (splitMonthlySeriesMirror) {
                // Série mensal (um lançamento por mês na origem): espelha N saídas com o mesmo grupo, não um contrato parcelado.
                base.installmentCount = null;
            } else if (srcInstallmentCountForSplit >= 2) {
                const { rows: splitAccRows } = await query(
                    `SELECT type FROM accounts WHERE id = $1 AND user_id = $2 LIMIT 1`,
                    [base.accountId, uid]
                );
                const accType = String(splitAccRows[0]?.type ?? '');
                const mirrorInstallments = accType === 'cartao_credito';
                base.installmentCount = mirrorInstallments ? srcInstallmentCountForSplit : 1;
            } else {
                base.installmentCount = null;
            }
            // #region agent log
            try {
                fs.appendFileSync(
                    path.join(ROOT, 'debug-7cece4.log'),
                    JSON.stringify({
                        sessionId: '7cece4',
                        runId: 'pre-fix',
                        hypothesisId: 'A',
                        location: 'index.js:POST/api/expenses:splitPath',
                        message: 'split mirror: recipient payload before insert',
                        data: {
                            srcInstallmentCountForSplit,
                            splitDebugGid: splitDebugGid || null,
                            splitDebugSeriesCount,
                            splitDebugNFromSrc,
                            splitDebugPerMonthAmount,
                            bodyAmount: Number(base.amount) || 0,
                            baseInstallmentCount: base.installmentCount ?? null,
                            splitMonthlySeriesMirror,
                            willSkipWantRecurring: true
                        },
                        timestamp: Date.now()
                    }) + '\n'
                );
            } catch {
                /* ignore */
            }
            // #endregion
        }

        const trace = movementTraceFromRequest(req, req.body);

        const wantRecurring =
            !splitRequestBind &&
            bodyWantsExpenseRecurring(req.body) &&
            (base.installmentCount == null || base.installmentCount === 1) &&
            wantsExpandedExpenseMonthlySeries(req, req.body);

        if (wantRecurring) {
            if (trace.externalRef) {
                return res.status(400).json({ error: 'externalRef não suportado em série recorrente de saídas' });
            }
            const seriesEnd = parseOptionalSeriesEndDate(req.body);
            const dates = monthDatesForExpenseSeries(base.date, seriesEnd);
            if (dates.length === 0) {
                return res.status(400).json({ error: 'Data inválida para série recorrente' });
            }
            const groupId = crypto.randomUUID();
            const rows = dates.map((date) => ({
                userId: uid,
                accountId: base.accountId,
                category: base.category,
                subcategory: base.subcategory,
                amount: base.amount,
                description: base.description,
                date,
                isPaid: false,
                isCofrinho: base.isCofrinho,
                installmentCount: null,
                recurringMonthly: false,
                cashOutConfirmedPeriods: null,
                recurrenceGroupId: groupId,
                isFixed: base.isFixed
            }));
            await withTransaction(async (client) => {
                for (const r of rows) {
                    const refOnly = await referenceOnlyForUserMovement(r.userId, r.date);
                    await client.query(
                        `INSERT INTO expenses (
                            id, user_id, account_id, category, subcategory, amount, description,
                            date, is_paid, is_cofrinho, installment_count, recurring_monthly,
                            cash_out_confirmed_periods, recurrence_group_id, is_fixed, reference_only, source
                         ) VALUES (
                            $1,$2,$3,$4,$5,$6,$7,
                            $8,$9,$10,$11,$12,
                            $13,$14,$15,$16,$17
                         )`,
                        [
                            crypto.randomUUID(),
                            r.userId,
                            r.accountId,
                            r.category,
                            r.subcategory,
                            r.amount,
                            r.description,
                            r.date,
                            r.isPaid,
                            r.isCofrinho,
                            r.installmentCount,
                            r.recurringMonthly,
                            r.cashOutConfirmedPeriods,
                            r.recurrenceGroupId,
                            r.isFixed ?? false,
                            refOnly,
                            trace.source
                        ]
                    );
                }
            });
            await safeUpsertBalanceSnapshot(uid);
            return res.json({
                ok: true,
                recurring: true,
                count: rows.length,
                recurrenceGroupId: groupId
            });
        }

        const createData = { ...base, recurrenceGroupId: null, ...trace };
        if (!splitRequestBind) delete createData.splitRequestId;
        if (splitRequestBind && splitRequestRow && !splitAlreadyAccepted && splitMonthlySeriesMirror) {
            const { rows: srcMonthRows } = await query(
                `SELECT e.date, e.id
                 FROM expenses e
                 WHERE e.user_id = $1 AND e.recurrence_group_id = $2
                 ORDER BY e.date`,
                [splitRequestRow.requesterUserId, splitDebugGid]
            );
            if (Array.isArray(srcMonthRows) && srcMonthRows.length >= 2) {
                const newGroupId = crypto.randomUUID();
                const perAm = Number(splitRequestRow.amount) || 0;
                const result = await withTransaction(async (client) => {
                    let firstExpense = null;
                    for (let i = 0; i < srcMonthRows.length; i++) {
                        const srcRow = srcMonthRows[i];
                        const d =
                            srcRow.date instanceof Date ? srcRow.date : new Date(srcRow.date);
                        const refExpM = await referenceOnlyForUserMovement(uid, d);
                        const eid = crypto.randomUUID();
                        const splitIdThis = i === 0 ? splitRequestBind : null;
                        const { rows: expRows } = await client.query(
                            `INSERT INTO expenses (
                                id, user_id, account_id, category, subcategory, amount, description,
                                date, created_at, is_paid, is_cofrinho, installment_count,
                                cash_out_confirmed_periods, recurring_monthly, recurrence_group_id,
                                is_fixed, split_request_id, reference_only
                             ) VALUES (
                                $1,$2,$3,$4,$5,$6,$7,
                                $8, now(), $9,$10,$11,
                                $12,$13,$14,
                                $15,$16,$17
                             )
                             RETURNING
                                id,
                                user_id AS "userId",
                                account_id AS "accountId",
                                category,
                                subcategory,
                                amount,
                                description,
                                date,
                                created_at AS "createdAt",
                                is_paid AS "isPaid",
                                is_cofrinho AS "isCofrinho",
                                installment_count AS "installmentCount",
                                cash_out_confirmed_periods AS "cashOutConfirmedPeriods",
                                recurring_monthly AS "recurringMonthly",
                                recurrence_group_id AS "recurrenceGroupId",
                                split_request_id AS "splitRequestId",
                                reference_only AS "referenceOnly",
                                is_fixed AS "isFixed"`,
                            [
                                eid,
                                createData.userId,
                                createData.accountId,
                                createData.category,
                                createData.subcategory,
                                perAm,
                                createData.description,
                                d,
                                createData.isPaid,
                                createData.isCofrinho,
                                null,
                                createData.cashOutConfirmedPeriods ?? null,
                                false,
                                newGroupId,
                                createData.isFixed ?? false,
                                splitIdThis,
                                refExpM
                            ]
                        );
                        if (i === 0) firstExpense = expRows[0];
                    }

                    const { rows: sourceRows } = await client.query(
                        `SELECT
                            e.description,
                            a.type AS "paymentType"
                         FROM expenses e
                         JOIN accounts a ON a.id = e.account_id AND a.user_id = e.user_id
                         WHERE e.id = $1 AND e.user_id = $2`,
                        [splitRequestRow.sourceExpenseId, splitRequestRow.requesterUserId]
                    );
                    const sourceDesc = String(sourceRows[0]?.description ?? 'Compra').trim() || 'Compra';

                    const { gain } = await maybeCreateSplitReimbursementOnAccept(client, {
                        split: {
                            id: splitRequestBind,
                            sourceExpenseId: splitRequestRow.sourceExpenseId,
                            requesterUserId: splitRequestRow.requesterUserId,
                            amount: splitRequestRow.amount,
                            requesterCreditAccountId: splitRequestRow.requesterCreditAccountId,
                            splitScope: splitRequestRow.splitScope
                        },
                        sourcePaymentType: sourceRows[0]?.paymentType,
                        sourceInstallmentCount: srcInstallmentCountForSplit,
                        sourceDescription: sourceDesc,
                        recipientExpenseIsPaid: Boolean(createData.isPaid)
                    });

                    const { rows: splitRows } = await client.query(
                        `SELECT
                            id,
                            source_expense_id AS "sourceExpenseId",
                            requester_user_id AS "requesterUserId",
                            recipient_user_id AS "recipientUserId",
                            amount,
                            requester_credit_account_id AS "requesterCreditAccountId",
                            COALESCE(split_scope, 'FULL_EXPENSE') AS "splitScope",
                            target_installment_index AS "targetInstallmentIndex",
                            target_period_key AS "targetPeriodKey",
                            COALESCE(is_settled, false) AS "isSettled",
                            status,
                            sender_proof_url AS "senderProofUrl",
                            created_gain_id AS "createdGainId",
                            created_at AS "createdAt",
                            updated_at AS "updatedAt"
                         FROM expense_split_requests
                         WHERE id = $1`,
                        [splitRequestBind]
                    );
                    return { expense: firstExpense, gain, split: splitRows[0] };
                });

                await safeUpsertBalanceSnapshot(uid);
                await safeUpsertBalanceSnapshot(splitRequestRow.requesterUserId);
                return res.json({
                    expense: normalizeMovement(result.expense),
                    gain: result.gain ? normalizeMovement(result.gain) : null,
                    split: result.split
                });
            }
        }
        if (splitRequestBind && splitRequestRow && !splitAlreadyAccepted) {
            // Confirma o aceite APÓS criar a saída do destinatário.
            const refExpSplit = await referenceOnlyForUserMovement(uid, createData.date);
            const result = await withTransaction(async (client) => {
                const expenseId = crypto.randomUUID();
                const { rows: expRows } = await client.query(
                    `INSERT INTO expenses (
                        id, user_id, account_id, category, subcategory, amount, description,
                        date, created_at, is_paid, is_cofrinho, installment_count,
                        cash_out_confirmed_periods, recurring_monthly, recurrence_group_id,
                        is_fixed, split_request_id, reference_only
                     ) VALUES (
                        $1,$2,$3,$4,$5,$6,$7,
                        $8, now(), $9,$10,$11,
                        $12,$13,$14,
                        $15,$16,$17
                     )
                     RETURNING
                        id,
                        user_id AS "userId",
                        account_id AS "accountId",
                        category,
                        subcategory,
                        amount,
                        description,
                        date,
                        created_at AS "createdAt",
                        is_paid AS "isPaid",
                        is_cofrinho AS "isCofrinho",
                        installment_count AS "installmentCount",
                        cash_out_confirmed_periods AS "cashOutConfirmedPeriods",
                        recurring_monthly AS "recurringMonthly",
                        recurrence_group_id AS "recurrenceGroupId",
                        split_request_id AS "splitRequestId",
                        reference_only AS "referenceOnly",
                        is_fixed AS "isFixed"`,
                    [
                        expenseId,
                        createData.userId,
                        createData.accountId,
                        createData.category,
                        createData.subcategory,
                        createData.amount,
                        createData.description,
                        createData.date,
                        createData.isPaid,
                        createData.isCofrinho,
                        createData.installmentCount,
                        createData.cashOutConfirmedPeriods ?? null,
                        createData.recurringMonthly ?? false,
                        null,
                        createData.isFixed ?? false,
                        splitRequestBind,
                        refExpSplit
                    ]
                );
                const expense = expRows[0];

                const { rows: sourceRows } = await client.query(
                    `SELECT
                        e.description,
                        a.type AS "paymentType"
                     FROM expenses e
                     JOIN accounts a ON a.id = e.account_id AND a.user_id = e.user_id
                     WHERE e.id = $1 AND e.user_id = $2`,
                    [splitRequestRow.sourceExpenseId, splitRequestRow.requesterUserId]
                );
                const sourceDesc = String(sourceRows[0]?.description ?? 'Compra').trim() || 'Compra';

                const { gain } = await maybeCreateSplitReimbursementOnAccept(client, {
                    split: {
                        id: splitRequestBind,
                        sourceExpenseId: splitRequestRow.sourceExpenseId,
                        requesterUserId: splitRequestRow.requesterUserId,
                        amount: splitRequestRow.amount,
                        requesterCreditAccountId: splitRequestRow.requesterCreditAccountId,
                        splitScope: splitRequestRow.splitScope
                    },
                    sourcePaymentType: sourceRows[0]?.paymentType,
                    sourceInstallmentCount: srcInstallmentCountForSplit,
                    sourceDescription: sourceDesc,
                    recipientExpenseIsPaid: Boolean(createData.isPaid)
                });

                const { rows: splitRows } = await client.query(
                    `SELECT
                        id,
                        source_expense_id AS "sourceExpenseId",
                        requester_user_id AS "requesterUserId",
                        recipient_user_id AS "recipientUserId",
                        amount,
                        requester_credit_account_id AS "requesterCreditAccountId",
                        COALESCE(split_scope, 'FULL_EXPENSE') AS "splitScope",
                        target_installment_index AS "targetInstallmentIndex",
                        target_period_key AS "targetPeriodKey",
                        COALESCE(is_settled, false) AS "isSettled",
                        status,
                        sender_proof_url AS "senderProofUrl",
                        created_gain_id AS "createdGainId",
                        created_at AS "createdAt",
                        updated_at AS "updatedAt"
                     FROM expense_split_requests
                     WHERE id = $1`,
                    [splitRequestBind]
                );
                const split = splitRows[0];

                return { expense, gain, split };
            });

            await safeUpsertBalanceSnapshot(uid);
            await safeUpsertBalanceSnapshot(splitRequestRow.requesterUserId);
            return res.json({
                expense: normalizeMovement(result.expense),
                gain: result.gain ? normalizeMovement(result.gain) : null,
                split: result.split
            });
        }

        if (splitRequestBind && splitRequestRow && splitAlreadyAccepted) {
            // Fluxo antigo: já existe extorno e status aceito; só cria a saída vinculada.
            const refExpAccepted = await referenceOnlyForUserMovement(uid, createData.date);
            const expenseId = crypto.randomUUID();
            const { rows: expRows } = await query(
                `INSERT INTO expenses (
                    id, user_id, account_id, category, subcategory, amount, description,
                    date, created_at, is_paid, is_cofrinho, installment_count,
                    cash_out_confirmed_periods, recurring_monthly, recurrence_group_id,
                    is_fixed, split_request_id, reference_only
                 ) VALUES (
                    $1,$2,$3,$4,$5,$6,$7,
                    $8, now(), $9,$10,$11,
                    $12,$13,$14,
                    $15,$16,$17
                 )
                 RETURNING
                    id,
                    user_id AS "userId",
                    account_id AS "accountId",
                    category,
                    subcategory,
                    amount,
                    description,
                    date,
                    created_at AS "createdAt",
                    is_paid AS "isPaid",
                    is_cofrinho AS "isCofrinho",
                    installment_count AS "installmentCount",
                    cash_out_confirmed_periods AS "cashOutConfirmedPeriods",
                    recurring_monthly AS "recurringMonthly",
                    recurrence_group_id AS "recurrenceGroupId",
                    split_request_id AS "splitRequestId",
                    reference_only AS "referenceOnly",
                    is_fixed AS "isFixed"`,
                [
                    expenseId,
                    createData.userId,
                    createData.accountId,
                    createData.category,
                    createData.subcategory,
                    createData.amount,
                    createData.description,
                    createData.date,
                    createData.isPaid,
                    createData.isCofrinho,
                    createData.installmentCount,
                    createData.cashOutConfirmedPeriods ?? null,
                    createData.recurringMonthly ?? false,
                    null,
                    createData.isFixed ?? false,
                    splitRequestBind,
                    refExpAccepted
                ]
            );
            const expense = expRows[0];
            await safeUpsertBalanceSnapshot(uid);
            return res.json({ expense: normalizeMovement(expense), split: splitRequestRow });
        }

        if (
            !createData.tripId &&
            String(createData.category ?? '').trim() === COFRINHO_CATEGORY &&
            String(createData.subcategory ?? '').trim()
        ) {
            const { rows: tripBucketRows } = await query(
                `SELECT trip_id AS "tripId"
                 FROM cofrinho_buckets
                 WHERE user_id = $1
                   AND trip_id IS NOT NULL
                   AND lower(trim(name)) = lower(trim($2))
                 LIMIT 1`,
                [uid, createData.subcategory]
            );
            if (tripBucketRows[0]?.tripId) {
                createData.tripId = tripBucketRows[0].tripId;
                if (createData.isCofrinho !== false) createData.isCofrinho = true;
            }
        }

        if (createData.tripId) await assertTripAccess(uid, createData.tripId);
        const refOnlyMain = await referenceOnlyForUserMovement(uid, createData.date);
        const expenseId = crypto.randomUUID();
        const { rows: expRows } = await query(
            `INSERT INTO expenses (
                id, user_id, account_id, category, subcategory, amount, description,
                date, created_at, is_paid, is_cofrinho, installment_count,
                cash_out_confirmed_periods, recurring_monthly, recurrence_group_id,
                is_fixed, reference_only, trip_id, trip_expense_id, paid_from_cofrinho,
                source, external_ref, receipt_url
             ) VALUES (
                $1,$2,$3,$4,$5,$6,$7,
                $8, now(), $9,$10,$11,
                $12,$13,$14,
                $15,$16,$17,$18,$19,
                $20,$21,$22
             )
             RETURNING
                id,
                user_id AS "userId",
                account_id AS "accountId",
                category,
                subcategory,
                amount,
                description,
                date,
                created_at AS "createdAt",
                is_paid AS "isPaid",
                is_cofrinho AS "isCofrinho",
                installment_count AS "installmentCount",
                cash_out_confirmed_periods AS "cashOutConfirmedPeriods",
                recurring_monthly AS "recurringMonthly",
                recurrence_group_id AS "recurrenceGroupId",
                split_request_id AS "splitRequestId",
                reference_only AS "referenceOnly",
                is_fixed AS "isFixed",
                trip_id AS "tripId",
                trip_expense_id AS "tripExpenseId",
                paid_from_cofrinho AS "paidFromCofrinho",
                source,
                external_ref AS "externalRef",
                receipt_url AS "receiptUrl"`,
            [
                expenseId,
                createData.userId,
                createData.accountId,
                createData.category,
                createData.subcategory,
                createData.amount,
                createData.description,
                createData.date,
                createData.isPaid,
                createData.isCofrinho,
                createData.installmentCount,
                createData.cashOutConfirmedPeriods ?? null,
                createData.recurringMonthly ?? false,
                null,
                createData.isFixed ?? false,
                refOnlyMain,
                createData.tripId ?? null,
                createData.tripExpenseId ?? null,
                createData.paidFromCofrinho === true,
                trace.source,
                trace.externalRef,
                trace.receiptUrl
            ]
        );
        const row = expRows[0];
        if (!createData.paidFromCofrinho) {
            await addLedgerEntryForMovement(uid, row, 'expense');
        }
        await safeUpsertBalanceSnapshot(uid);
        res.json(normalizeMovement(row));
    } catch (e) {
        console.error('POST /api/expenses', e);
        if (isExternalRefUniqueViolation(e)) {
            return res.status(409).json({ error: 'Já existe saída com este externalRef para o usuário' });
        }
        const code = e.statusCode || 500;
        res.status(code).json({ error: e.message || 'Erro ao criar saída' });
    }
});

function civilMonthIndex(d) {
    return d.getFullYear() * 12 + d.getMonth();
}

/**
 * Edição de um mês projetado da assinatura: grava esse mês (e os seguintes, se o escopo pedir)
 * no cartão novo e deixa a cobrança anterior no cartão em que ela já caiu.
 */
async function applySeriesAccountFromMonth(uid, existing, data, body, scope) {
    const gid = String(existing?.recurrenceGroupId ?? '').trim();
    if (!gid || scope === 'all') return null;
    const fromIso = String(body?.seriesAccountFrom ?? '').trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fromIso)) return null;
    const from = new Date(`${fromIso}T12:00:00`);
    const existingDate = new Date(existing.date);
    if (Number.isNaN(from.getTime()) || Number.isNaN(existingDate.getTime())) return null;
    if (civilMonthIndex(from) <= civilMonthIndex(existingDate)) return null;

    const monthStart = new Date(from.getFullYear(), from.getMonth(), 1, 0, 0, 0, 0);
    const nextMonth = new Date(from.getFullYear(), from.getMonth() + 1, 1, 0, 0, 0, 0);
    const { rows: monthRows } = await query(
        `SELECT id
         FROM expenses
         WHERE user_id = $1
           AND recurrence_group_id = $2
           AND date >= $3
           AND date < $4
         ORDER BY date
         LIMIT 1`,
        [uid, gid, monthStart, nextMonth]
    );

    let targetId = monthRows[0]?.id ?? null;
    if (targetId) {
        await query(
            `UPDATE expenses
             SET account_id = $3,
                 category = $4,
                 subcategory = $5,
                 amount = $6,
                 description = $7
             WHERE user_id = $1 AND id = $2`,
            [
                uid,
                targetId,
                data.accountId,
                data.category,
                data.subcategory,
                data.amount,
                data.description
            ]
        );
    } else {
        targetId = crypto.randomUUID();
        const refOnly = await referenceOnlyForUserMovement(uid, from);
        await query(
            `INSERT INTO expenses (
                id, user_id, account_id, category, subcategory, amount, description,
                date, created_at, is_paid, is_cofrinho, installment_count,
                recurring_monthly, recurrence_group_id, is_fixed, reference_only
             ) VALUES (
                $1,$2,$3,$4,$5,$6,$7,
                $8, now(), false, $9, 1,
                false, $10, $11, $12
             )`,
            [
                targetId,
                uid,
                data.accountId,
                data.category,
                data.subcategory,
                data.amount,
                data.description,
                from,
                data.isCofrinho ?? false,
                gid,
                data.isFixed ?? false,
                refOnly
            ]
        );
    }

    if (scope === 'future') {
        await query(
            `UPDATE expenses
             SET account_id = $3,
                 category = $4,
                 subcategory = $5,
                 amount = $6,
                 description = $7
             WHERE user_id = $1
               AND recurrence_group_id = $2
               AND date >= $8
               AND id <> $9`,
            [
                uid,
                gid,
                data.accountId,
                data.category,
                data.subcategory,
                data.amount,
                data.description,
                monthStart,
                existing.id
            ]
        );
    }

    const { rows } = await query(
        `SELECT
            id,
            user_id AS "userId",
            account_id AS "accountId",
            category,
            subcategory,
            amount,
            description,
            date,
            is_paid AS "isPaid",
            installment_count AS "installmentCount",
            recurring_monthly AS "recurringMonthly",
            recurrence_group_id AS "recurrenceGroupId"
         FROM expenses
         WHERE user_id = $1 AND id = $2`,
        [uid, targetId]
    );
    return rows[0] || { id: targetId };
}

const putExpenseHandler = async (req, res) => {
    try {
        const uid = req.session.userId;
        const { rows: existingRows } = await query(
            `SELECT
                id,
                is_paid AS "isPaid",
                split_request_id AS "splitRequestId",
                recurrence_group_id AS "recurrenceGroupId",
                description,
                category,
                subcategory,
                account_id AS "accountId",
                is_fixed AS "isFixed",
                installment_count AS "installmentCount",
                date
             FROM expenses
             WHERE id = $1 AND ${expenseAccessibleToUserSql(2, '')}`,
            [req.params.id, uid]
        );
        const existing = existingRows[0] || null;
        if (!existing) return res.status(404).json({ error: 'Não encontrado' });
        const data = expensePayloadFromBody(req.body, uid);
        if (existing.recurrenceGroupId != null && String(existing.recurrenceGroupId).trim() !== '') {
            data.recurrenceGroupId = String(existing.recurrenceGroupId).trim();
            normalizeMonthlySeriesExpenseFields(data);
        }
        const seriesSplit = await applySeriesAccountFromMonth(
            uid,
            existing,
            data,
            req.body,
            parseRecurrenceEditScope(req.body)
        );
        if (seriesSplit) {
            await safeUpsertBalanceSnapshot(uid);
            return res.json(seriesSplit);
        }
        if (!('cashOutConfirmedPeriods' in (req.body || {}))) {
            delete data.cashOutConfirmedPeriods;
        }
        if (!('recurringMonthly' in (req.body || {}))) {
            delete data.recurringMonthly;
        }
        if (!('isFixed' in (req.body || {}))) {
            delete data.isFixed;
        }
        await assertAccountBelongsToUser(data.accountId, uid);
        if (data.tripId) await assertTripAccess(uid, data.tripId);
        const refOnlyPut = await referenceOnlyForUserMovement(uid, data.date);
        const sets = [];
        const params = [];
        let i = 1;
        function addSet(sqlKey, value) {
            sets.push(`${sqlKey} = $${i++}`);
            params.push(value);
        }
        addSet('account_id', data.accountId);
        addSet('category', data.category);
        addSet('subcategory', data.subcategory);
        addSet('amount', data.amount);
        addSet('description', data.description);
        addSet('date', data.date);
        addSet('is_paid', data.isPaid);
        addSet('is_cofrinho', data.isCofrinho);
        addSet('installment_count', data.installmentCount);
        addSet('reference_only', refOnlyPut);
        if ('recurringMonthly' in data) addSet('recurring_monthly', data.recurringMonthly);
        if ('isFixed' in data) addSet('is_fixed', data.isFixed);
        if ('cashOutConfirmedPeriods' in data)
            addSet('cash_out_confirmed_periods', data.cashOutConfirmedPeriods);
        if ('cashOutPaidOn' in data) {
            sets.push(`cash_out_paid_on = $${i++}::jsonb`);
            params.push(data.cashOutPaidOn);
        }
        if ('tripId' in req.body) addSet('trip_id', data.tripId ?? null);
        if ('tripExpenseId' in req.body) addSet('trip_expense_id', data.tripExpenseId ?? null);
        if ('paidFromCofrinho' in req.body || 'paid_from_cofrinho' in req.body) {
            addSet('paid_from_cofrinho', data.paidFromCofrinho === true);
        }

        const idParam = i;
        const uidParam = i + 1;
        params.push(req.params.id, uid);
        const { rows: updatedRows } = await query(
            `UPDATE expenses
             SET ${sets.join(', ')}
             WHERE id = $${idParam} AND ${expenseAccessibleToUserSql(uidParam, '')}
             RETURNING
                id,
                user_id AS "userId",
                account_id AS "accountId",
                category,
                subcategory,
                amount,
                description,
                date,
                created_at AS "createdAt",
                is_paid AS "isPaid",
                is_cofrinho AS "isCofrinho",
                installment_count AS "installmentCount",
                cash_out_confirmed_periods AS "cashOutConfirmedPeriods",
                recurring_monthly AS "recurringMonthly",
                recurrence_group_id AS "recurrenceGroupId",
                split_request_id AS "splitRequestId",
                reference_only AS "referenceOnly",
                is_fixed AS "isFixed",
                trip_id AS "tripId",
                trip_expense_id AS "tripExpenseId",
                paid_from_cofrinho AS "paidFromCofrinho"`,
            params
        );
        let updated = updatedRows[0] || null;
        if (updated && !updated.paidFromCofrinho) {
            await addLedgerEntryForMovement(uid, updated, 'expense');
        }

        const recurrenceScope = parseRecurrenceEditScope(req.body);
        const gidBeforeRepair =
            existing.recurrenceGroupId != null ? String(existing.recurrenceGroupId).trim() : '';
        if (gidBeforeRepair && updated) {
            const repaired = await repairRecurrenceGroupSchedule(uid, gidBeforeRepair);
            if (repaired) await safeUpsertBalanceSnapshot(uid);
        }
        const recurrenceGroupId =
            existing.recurrenceGroupId != null ? String(existing.recurrenceGroupId).trim() : '';
        let recurrenceGroupConsolidated = false;
        if (
            updated &&
            data.recurringMonthly === true &&
            recurrenceGroupId &&
            recurrenceScope === 'all'
        ) {
            const anchorDate = data.date instanceof Date ? data.date : new Date(data.date);
            await consolidateRecurrenceGroupToRecurringMonthly(
                uid,
                recurrenceGroupId,
                req.params.id,
                Number.isNaN(anchorDate.getTime()) ? new Date(existing.date) : anchorDate
            );
            recurrenceGroupConsolidated = true;
            const { rows: refetchRows } = await query(
                `SELECT
                    id,
                    user_id AS "userId",
                    account_id AS "accountId",
                    category,
                    subcategory,
                    amount,
                    description,
                    date,
                    created_at AS "createdAt",
                    is_paid AS "isPaid",
                    is_cofrinho AS "isCofrinho",
                    installment_count AS "installmentCount",
                    cash_out_confirmed_periods AS "cashOutConfirmedPeriods",
                    recurring_monthly AS "recurringMonthly",
                    recurrence_group_id AS "recurrenceGroupId",
                    split_request_id AS "splitRequestId",
                    reference_only AS "referenceOnly",
                    is_fixed AS "isFixed",
                    trip_id AS "tripId",
                    trip_expense_id AS "tripExpenseId",
                    paid_from_cofrinho AS "paidFromCofrinho"
                 FROM expenses
                 WHERE id = $1 AND user_id = $2`,
                [req.params.id, uid]
            );
            if (refetchRows[0]) updated = refetchRows[0];
        }
        const contractInstRaw = Math.max(
            0,
            parseInt(String(data.installmentCount ?? existing.installmentCount ?? '1'), 10) || 0
        );
        const contractAccount = await fetchAccountByIdForUser(
            uid,
            data.accountId ?? existing.accountId
        );
        const contractCategory = String(data.category ?? existing.category ?? '').trim();
        const blockCardAssinaturaContract =
            contractAccount &&
            isCreditCardType(contractAccount.type) &&
            /assinatur/i.test(contractCategory);
        if (blockCardAssinaturaContract) {
            data.installmentCount = 1;
            data.recurringMonthly = true;
        }
        const contractInst = blockCardAssinaturaContract ? 0 : contractInstRaw;
        let installmentContractApplied = false;
        if (updated && contractInst >= 2 && !blockCardAssinaturaContract) {
            if (recurrenceGroupId) {
                await consolidateRecurrenceGroupToInstallmentContract(
                    uid,
                    recurrenceGroupId,
                    req.params.id,
                    data
                );
                installmentContractApplied = true;
            } else if (recurrenceScope !== 'one') {
                const existingInst = Math.max(
                    1,
                    parseInt(String(existing.installmentCount ?? '1'), 10) || 1
                );
                if (existingInst < 2) {
                    await consolidateLegacySeriesToInstallmentContract(uid, existing, req.params.id, data);
                    installmentContractApplied = true;
                }
            }
        }
        if (
            !recurrenceGroupConsolidated &&
            !installmentContractApplied &&
            updated &&
            recurrenceScope !== 'one' &&
            recurrenceGroupId
        ) {
            const anchorDate = data.date instanceof Date ? data.date : new Date(data.date);
            const siblingSets = [];
            const siblingParams = [];
            let si = 1;
            function addSiblingSet(sqlKey, value) {
                siblingSets.push(`${sqlKey} = $${si++}`);
                siblingParams.push(value);
            }
            addSiblingSet('account_id', data.accountId);
            addSiblingSet('category', data.category);
            addSiblingSet('subcategory', data.subcategory);
            addSiblingSet('amount', data.amount);
            addSiblingSet('description', data.description);
            addSiblingSet('is_cofrinho', data.isCofrinho);
            addSiblingSet('installment_count', data.installmentCount);
            if ('isFixed' in data) addSiblingSet('is_fixed', data.isFixed);
            if ('cashOutConfirmedPeriods' in data) {
                addSiblingSet('cash_out_confirmed_periods', data.cashOutConfirmedPeriods);
            }
            if ('tripId' in req.body) addSiblingSet('trip_id', data.tripId ?? null);
            if ('tripExpenseId' in req.body) addSiblingSet('trip_expense_id', data.tripExpenseId ?? null);
            if ('paidFromCofrinho' in req.body || 'paid_from_cofrinho' in req.body) {
                addSiblingSet('paid_from_cofrinho', data.paidFromCofrinho === true);
            }

            const uidIdx = si++;
            const gidIdx = si++;
            const anchorIdIdx = si++;
            siblingParams.push(uid, recurrenceGroupId, req.params.id);
            let dateClause = '';
            if (recurrenceScope === 'future' && !Number.isNaN(anchorDate.getTime())) {
                dateClause = ` AND date >= $${si++}`;
                siblingParams.push(anchorDate);
            }
            await query(
                `UPDATE expenses
                 SET ${siblingSets.join(', ')}
                 WHERE user_id = $${uidIdx}
                   AND recurrence_group_id = $${gidIdx}
                   AND id <> $${anchorIdIdx}${dateClause}`,
                siblingParams
            );
            const seriesEnd = parseOptionalSeriesEndDate(req.body);
            if (seriesEnd) {
                await syncRecurrenceGroupToSeriesEnd(
                    uid,
                    recurrenceGroupId,
                    seriesEnd,
                    updated,
                    recurrenceScope,
                    anchorDate
                );
            }
        } else if (
            !recurrenceGroupConsolidated &&
            !installmentContractApplied &&
            updated &&
            recurrenceScope !== 'one'
        ) {
            const nInst = Math.max(
                1,
                parseInt(String(existing.installmentCount ?? '1'), 10) || 1
            );
            if (nInst < 2) {
                const anchorDate = data.date instanceof Date ? data.date : new Date(data.date);
                const siblingSets = [];
                const siblingParams = [];
                let si = 1;
                function addLegacySiblingSet(sqlKey, value) {
                    siblingSets.push(`${sqlKey} = $${si++}`);
                    siblingParams.push(value);
                }
                addLegacySiblingSet('account_id', data.accountId);
                addLegacySiblingSet('category', data.category);
                addLegacySiblingSet('subcategory', data.subcategory);
                addLegacySiblingSet('amount', data.amount);
                addLegacySiblingSet('description', data.description);
                addLegacySiblingSet('is_cofrinho', data.isCofrinho);
                addLegacySiblingSet('installment_count', data.installmentCount);
                if ('isFixed' in data) addLegacySiblingSet('is_fixed', data.isFixed);
                if ('cashOutConfirmedPeriods' in data) {
                    addLegacySiblingSet('cash_out_confirmed_periods', data.cashOutConfirmedPeriods);
                }
                if ('tripId' in req.body) addLegacySiblingSet('trip_id', data.tripId ?? null);
                if ('tripExpenseId' in req.body) addLegacySiblingSet('trip_expense_id', data.tripExpenseId ?? null);
                if ('paidFromCofrinho' in req.body || 'paid_from_cofrinho' in req.body) {
                    addLegacySiblingSet('paid_from_cofrinho', data.paidFromCofrinho === true);
                }

                const uidIdx = si++;
                const descIdx = si++;
                const catIdx = si++;
                const subIdx = si++;
                const accIdx = si++;
                const fixedIdx = si++;
                const anchorIdIdx = si++;
                const existingFixed =
                    existing.isFixed === true ||
                    existing.isFixed === 'true' ||
                    existing.isFixed === 1 ||
                    existing.isFixed === '1';
                siblingParams.push(
                    uid,
                    existing.description,
                    existing.category,
                    existing.subcategory ?? '',
                    existing.accountId,
                    existingFixed,
                    req.params.id
                );
                let dateClause = '';
                if (recurrenceScope === 'future' && !Number.isNaN(anchorDate.getTime())) {
                    dateClause = ` AND date >= $${si++}`;
                    siblingParams.push(anchorDate);
                }
                await query(
                    `UPDATE expenses
                     SET ${siblingSets.join(', ')}
                     WHERE user_id = $${uidIdx}
                       AND description = $${descIdx}
                       AND category = $${catIdx}
                       AND COALESCE(subcategory, '') = $${subIdx}
                       AND account_id = $${accIdx}
                       AND is_fixed = $${fixedIdx}
                       AND COALESCE(installment_count, 1) = 1
                       AND recurrence_group_id IS NULL
                       AND id <> $${anchorIdIdx}${dateClause}`,
                    siblingParams
                );
            }
        }

        const becamePaid = existing.isPaid !== true && data.isPaid === true;
        let splitReqId = updated?.splitRequestId ? String(updated.splitRequestId) : '';
        if (!splitReqId && updated?.recurrenceGroupId) {
            const rg = String(updated.recurrenceGroupId).trim();
            if (rg) {
                const { rows: sib } = await query(
                    `SELECT split_request_id AS "splitRequestId"
                     FROM expenses
                     WHERE user_id = $1
                       AND recurrence_group_id = $2
                       AND split_request_id IS NOT NULL
                     LIMIT 1`,
                    [uid, rg]
                );
                if (sib[0]?.splitRequestId) splitReqId = String(sib[0].splitRequestId);
            }
        }
        if (becamePaid && splitReqId) {
            const { posted, gain } = await maybeCreateSplitReimbursementOnRecipientMarkedPaid(
                { query },
                {
                    splitRequestId: splitReqId,
                    recipientUserId: uid
                }
            );
            if (posted && gain?.userId) {
                await safeUpsertBalanceSnapshot(gain.userId);
            }
        }

        const gidAfter =
            updated?.recurrenceGroupId != null ? String(updated.recurrenceGroupId).trim() : '';
        if (gidAfter) await normalizeRecurrenceGroupInstallmentCounts(uid, gidAfter);

        await safeUpsertBalanceSnapshot(uid);
        res.json(normalizeMovement(updated));
    } catch (e) {
        console.error('PUT /api/expenses', e);
        const code = e.statusCode || 500;
        res.status(code).json({ error: e.message || 'Erro ao atualizar saída' });
    }
};

/**
 * Edição em lote: apenas campos listados em `patch` são alterados nas saídas cujos `ids`
 * pertencem ao utilizador ({ accountId?, isFixed?, isPaid?, isCofrinho?, category?, subcategory? }).
 * Antes de `/api/expenses/:id` — evita tratar `batch` como id.
 */
app.patch('/api/expenses/batch', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const rawIds = req.body?.ids;
        const patchRaw = req.body?.patch && typeof req.body.patch === 'object' ? req.body.patch : null;
        if (!Array.isArray(rawIds) || rawIds.length === 0 || !patchRaw) {
            return res.status(400).json({ error: 'Envie ids (array) e patch (objeto)' });
        }
        const ids = [...new Set(rawIds.map((x) => String(x ?? '').trim()).filter(Boolean))].slice(0, 150);
        if (ids.length === 0) {
            return res.status(400).json({ error: 'Nenhum id válido' });
        }

        const patchApplied = {};
        const accIn = patchRaw.accountId != null ? String(patchRaw.accountId).trim() : '';
        if (accIn) patchApplied.accountId = accIn;
        if ('isFixed' in patchRaw)
            patchApplied.isFixed =
                patchRaw.isFixed === true ||
                patchRaw.isFixed === 'true' ||
                patchRaw.isFixed === 1 ||
                patchRaw.isFixed === '1';
        if ('isPaid' in patchRaw)
            patchApplied.isPaid =
                patchRaw.isPaid === true ||
                patchRaw.isPaid === 'true' ||
                patchRaw.isPaid === 1 ||
                patchRaw.isPaid === '1';
        if ('isCofrinho' in patchRaw)
            patchApplied.isCofrinho =
                patchRaw.isCofrinho === true ||
                patchRaw.isCofrinho === 'true' ||
                patchRaw.isCofrinho === 1 ||
                patchRaw.isCofrinho === '1';
        if ('category' in patchRaw && patchRaw.category != null) {
            const c = String(patchRaw.category).trim();
            if (c) patchApplied.category = c;
        }
        if ('subcategory' in patchRaw) {
            const s = patchRaw.subcategory;
            if (s === null || s === '')
                patchApplied.subcategory = null;
            else {
                const t = String(s).trim();
                patchApplied.subcategory = t || null;
            }
        }

        if (Object.keys(patchApplied).length === 0) {
            return res.status(400).json({ error: 'Nenhum campo para atualizar em patch' });
        }

        if (patchApplied.accountId) await assertAccountBelongsToUser(patchApplied.accountId, uid);

        let modified = 0;
        for (const id of ids) {
            const { rows: selRows } = await query(
                `SELECT
                    id,
                    user_id AS "userId",
                    account_id AS "accountId",
                    category,
                    subcategory,
                    amount,
                    description,
                    date,
                    created_at AS "createdAt",
                    is_paid AS "isPaid",
                    is_cofrinho AS "isCofrinho",
                    installment_count AS "installmentCount",
                    cash_out_confirmed_periods AS "cashOutConfirmedPeriods",
                    recurring_monthly AS "recurringMonthly",
                    recurrence_group_id AS "recurrenceGroupId",
                    split_request_id AS "splitRequestId",
                    reference_only AS "referenceOnly",
                    is_fixed AS "isFixed"
                 FROM expenses
                 WHERE id = $1 AND user_id = $2`,
                [id, uid]
            );
            const ex = selRows[0] || null;
            if (!ex) continue;

            const merged = { ...ex };
            if ('accountId' in patchApplied) merged.accountId = patchApplied.accountId;
            if ('isFixed' in patchApplied) merged.isFixed = patchApplied.isFixed;
            if ('isPaid' in patchApplied) merged.isPaid = patchApplied.isPaid;
            if ('isCofrinho' in patchApplied) merged.isCofrinho = patchApplied.isCofrinho;
            if ('category' in patchApplied) {
                merged.category = patchApplied.category;
                if (!('subcategory' in patchApplied)) merged.subcategory = null;
            }
            if ('subcategory' in patchApplied) merged.subcategory = patchApplied.subcategory;

            await assertAccountBelongsToUser(merged.accountId, uid);
            const refOnlyPut = await referenceOnlyForUserMovement(uid, merged.date);

            await query(
                `UPDATE expenses SET
                    account_id = $3,
                    category = $4,
                    subcategory = $5,
                    amount = $6,
                    description = $7,
                    date = $8,
                    is_paid = $9,
                    is_cofrinho = $10,
                    installment_count = $11,
                    reference_only = $12,
                    recurring_monthly = $13,
                    is_fixed = $14,
                    cash_out_confirmed_periods = $15
                WHERE id = $1 AND user_id = $2`,
                [
                    id,
                    uid,
                    merged.accountId,
                    merged.category,
                    merged.subcategory,
                    merged.amount,
                    merged.description,
                    merged.date,
                    merged.isPaid,
                    merged.isCofrinho,
                    merged.installmentCount ?? null,
                    refOnlyPut,
                    merged.recurringMonthly ?? false,
                    merged.isFixed ?? false,
                    merged.cashOutConfirmedPeriods ?? null
                ]
            );

            const becamePaid = ex.isPaid !== true && merged.isPaid === true;
            let splitReqId = merged.splitRequestId ? String(merged.splitRequestId) : '';
            if (!splitReqId && merged.recurrenceGroupId) {
                const rg = String(merged.recurrenceGroupId).trim();
                if (rg) {
                    const { rows: sib } = await query(
                        `SELECT split_request_id AS "splitRequestId"
                         FROM expenses
                         WHERE user_id = $1
                           AND recurrence_group_id = $2
                           AND split_request_id IS NOT NULL
                         LIMIT 1`,
                        [uid, rg]
                    );
                    if (sib[0]?.splitRequestId) splitReqId = String(sib[0].splitRequestId);
                }
            }
            if (becamePaid && splitReqId) {
                const { posted, gain } = await maybeCreateSplitReimbursementOnRecipientMarkedPaid(
                    { query },
                    {
                        splitRequestId: splitReqId,
                        recipientUserId: uid
                    }
                );
                if (posted && gain?.userId) {
                    await safeUpsertBalanceSnapshot(gain.userId);
                }
            }

            modified += 1;
        }

        await safeUpsertBalanceSnapshot(uid);
        res.json({ modified, requested: ids.length });
    } catch (e) {
        console.error('PATCH /api/expenses/batch', e);
        const code = e.statusCode || 500;
        res.status(code).json({ error: e.message || 'Erro ao atualizar saídas em lote' });
    }
});

app.put('/api/expenses/:id', requireAuth, putExpenseHandler);
app.patch('/api/expenses/:id', requireAuth, putExpenseHandler);

/** Marca um período (YYYY-MM-DD ou YYYY-MM) como pago para efeito de débito no saldo (modo confirmação manual). */
app.post('/api/expenses/:id/confirm-cash-out', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const periodKey = String(req.body?.periodKey ?? '').trim();
        if (!periodKey) {
            return res.status(400).json({ error: 'periodKey é obrigatório' });
        }
        const { rows: existingRows } = await query(
            `SELECT
                cash_out_confirmed_periods AS "cashOutConfirmedPeriods",
                cash_out_paid_on AS "cashOutPaidOn",
                split_request_id AS "splitRequestId",
                account_id AS "accountId",
                recurrence_group_id AS "recurrenceGroupId",
                COALESCE(installment_count, 1) AS "installmentCount"
             FROM expenses
             WHERE id = $1 AND user_id = $2`,
            [req.params.id, uid]
        );
        const existing = existingRows[0] || null;
        if (!existing) return res.status(404).json({ error: 'Não encontrado' });
        let effectiveSplitRequestId = existing.splitRequestId
            ? String(existing.splitRequestId)
            : '';
        if (!effectiveSplitRequestId && existing.recurrenceGroupId) {
            const rg = String(existing.recurrenceGroupId).trim();
            if (rg) {
                const { rows: sib } = await query(
                    `SELECT split_request_id AS "splitRequestId"
                     FROM expenses
                     WHERE user_id = $1
                       AND recurrence_group_id = $2
                       AND split_request_id IS NOT NULL
                     LIMIT 1`,
                    [uid, rg]
                );
                if (sib[0]?.splitRequestId) {
                    effectiveSplitRequestId = String(sib[0].splitRequestId);
                }
            }
        }
        let arr = [];
        try {
            arr = JSON.parse(existing.cashOutConfirmedPeriods || '[]');
        } catch {
            arr = [];
        }
        if (!Array.isArray(arr)) arr = [];
        const alreadyHad = arr.includes(periodKey);
        let payerExpenseAccountType = '';
        let splitCashOutReimbursementPosted = false;
        let splitCashOutReimbursementAmount = null;
        const paidTodayKey = calendarDayKeyFromDate(new Date());
        let paidOnJson =
            existing.cashOutPaidOn != null
                ? typeof existing.cashOutPaidOn === 'string'
                    ? existing.cashOutPaidOn
                    : JSON.stringify(existing.cashOutPaidOn)
                : '{}';
        const needsPaidOnBackfill = (raw) => {
            try {
                const obj = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw || {};
                if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return true;
                const pk = String(periodKey).trim();
                if (obj[pk]) return false;
                if (/^\d{4}-\d{2}-\d{2}$/.test(pk) && obj[pk.slice(0, 7)]) return false;
                if (/^\d{4}-\d{2}$/.test(pk)) return false;
                return true;
            } catch {
                return true;
            }
        };
        if (!alreadyHad || needsPaidOnBackfill(paidOnJson)) {
            paidOnJson = mergeCashOutPaidOn(existing.cashOutPaidOn ?? paidOnJson, periodKey, paidTodayKey);
        }
        if (!alreadyHad) arr.push(periodKey);
        const nInst = Math.max(1, parseInt(String(existing.installmentCount ?? '1'), 10) || 1);
        let markPurchasePaid = false;
        if (nInst < 2 && existing.accountId) {
            const { rows: typeRows } = await query(
                `SELECT type FROM accounts WHERE id = $1 LIMIT 1`,
                [existing.accountId]
            );
            markPurchasePaid = String(typeRows[0]?.type ?? '') === 'cartao_credito';
        }
        const { rows: updatedRows } = await query(
            `UPDATE expenses
             SET cash_out_confirmed_periods = $3,
                 cash_out_paid_on = $4::jsonb,
                 is_paid = CASE WHEN $5::boolean THEN true ELSE is_paid END
             WHERE id = $1 AND user_id = $2
             RETURNING
                id,
                user_id AS "userId",
                account_id AS "accountId",
                category,
                subcategory,
                amount,
                description,
                date,
                created_at AS "createdAt",
                is_paid AS "isPaid",
                is_cofrinho AS "isCofrinho",
                installment_count AS "installmentCount",
                cash_out_confirmed_periods AS "cashOutConfirmedPeriods",
                recurring_monthly AS "recurringMonthly",
                recurrence_group_id AS "recurrenceGroupId",
                split_request_id AS "splitRequestId",
                reference_only AS "referenceOnly",
                is_fixed AS "isFixed",
                cash_out_paid_on AS "cashOutPaidOn"`,
            [req.params.id, uid, JSON.stringify(arr), paidOnJson, markPurchasePaid]
        );
        const updated = updatedRows[0] || null;
        if (updated) await addLedgerEntryForMovement(uid, updated, 'expense');
        await safeUpsertBalanceSnapshot(uid);

        // Split parcelado: extorno por parcela SOMENTE em despesas que NÃO são cartão.
        // Cartão: o split serve para "custo líquido" e não gera entrada (reembolso) no caixa.
        // (idempotente: só roda quando este periodKey foi adicionado agora).
        if (!alreadyHad && effectiveSplitRequestId) {
            const srId = String(effectiveSplitRequestId).trim();
            if (srId) {
                const { rows: payAccRows } = await query(
                    `SELECT type FROM accounts WHERE id = $1 AND user_id = $2 LIMIT 1`,
                    [existing.accountId, uid]
                );
                const payType = String(payAccRows[0]?.type ?? '');
                payerExpenseAccountType = payType;
                if (payType === 'cartao_credito') {
                    // Não cria ganhos por confirmação para cartão.
                    await notifySplitRequesterOnRecipientCashOutConfirm({
                        alreadyHad,
                        effectiveSplitRequestId,
                        payerUserId: uid,
                        periodKey,
                        payerExpenseAccountType: payType,
                        reimbursementPosted: false,
                        reimbursementAmount: null
                    });
                    res.json(normalizeMovement(updated));
                    return;
                }
                const { rows: srRows } = await query(
                    `SELECT
                        id,
                        source_expense_id AS "sourceExpenseId",
                        requester_user_id AS "requesterUserId",
                        recipient_user_id AS "recipientUserId",
                        amount,
                        requester_credit_account_id AS "requesterCreditAccountId",
                        COALESCE(split_scope, 'FULL_EXPENSE') AS "splitScope",
                        status,
                        source_installment_count AS "sourceInstallmentCount"
                     FROM expense_split_requests
                     WHERE id = $1`,
                    [srId]
                );
                const sr = srRows[0] || null;
                const st = String(sr?.status ?? '').toUpperCase();
                const scope = String(sr?.splitScope ?? 'FULL_EXPENSE').toUpperCase();
                if (sr && st === 'ACCEPTED' && scope === 'FULL_EXPENSE') {
                    const { rows: srcRows } = await query(
                        `SELECT
                            description,
                            COALESCE(installment_count, 1) AS n,
                            recurrence_group_id AS "recurrenceGroupId"
                         FROM expenses
                         WHERE id = $1 AND user_id = $2
                         LIMIT 1`,
                        [sr.sourceExpenseId, sr.requesterUserId]
                    );
                    const nDb = Math.max(1, parseInt(String(srcRows[0]?.n ?? '1'), 10) || 1);
                    const nSr = parseInt(String(sr?.sourceInstallmentCount ?? ''), 10);
                    const n =
                        Number.isFinite(nSr) && nSr >= 2 && nSr <= 99
                            ? Math.max(nDb, nSr)
                            : nDb;
                    if (n >= 2) {
                        const hasSeries =
                            srcRows[0]?.recurrenceGroupId != null &&
                            String(srcRows[0].recurrenceGroupId).trim() !== '';
                        // Série: `sr.amount` no pedido é a parte do outro **por mês**; o total da saída
                        // do destinatário = sr.amount × n. Aqui o extorno por mês = sr.amount, não amount/n.
                        const per = hasSeries && nDb < 2
                            ? Number(sr.amount) || 0
                            : (Number(sr.amount) || 0) / n;
                        const gainAccountId = String(sr.requesterCreditAccountId ?? '').trim();
                        if (per > 0 && gainAccountId) {
                            const sourceDesc =
                                String(srcRows[0]?.description ?? 'Compra').trim() || 'Compra';
                            const gainDescription = `Estorno parcela ${periodKey} — ${sourceDesc}`;
                            const { rows: dupGainRows } = await query(
                                `SELECT id
                                 FROM gains
                                 WHERE user_id = $1
                                   AND related_expense_id = $2
                                   AND description = $3
                                 LIMIT 1`,
                                [sr.requesterUserId, sr.sourceExpenseId, gainDescription]
                            );
                            if (!dupGainRows[0]) {
                                const refGain = await referenceOnlyForUserMovement(
                                    sr.requesterUserId,
                                    new Date()
                                );
                                await query(
                                    `INSERT INTO gains (
                                        id, user_id, account_id, category, subcategory, amount, description,
                                        date, is_paid, recurrence_group_id, related_expense_id, reference_only
                                     ) VALUES (
                                        $1,$2,$3,'Reembolsos','PIX',$4,$5,
                                        now(), true, NULL, $6, $7
                                     )`,
                                    [
                                        crypto.randomUUID(),
                                        sr.requesterUserId,
                                        gainAccountId,
                                        per,
                                        gainDescription,
                                        sr.sourceExpenseId,
                                        refGain
                                    ]
                                );
                                await safeUpsertBalanceSnapshot(sr.requesterUserId);
                                splitCashOutReimbursementPosted = true;
                                splitCashOutReimbursementAmount = per;
                            }
                        }
                    }
                }
            }
        }

        if (!alreadyHad && effectiveSplitRequestId) {
            await notifySplitRequesterOnRecipientCashOutConfirm({
                alreadyHad,
                effectiveSplitRequestId,
                payerUserId: uid,
                periodKey,
                payerExpenseAccountType,
                reimbursementPosted: splitCashOutReimbursementPosted,
                reimbursementAmount: splitCashOutReimbursementAmount
            });
        }

        res.json(normalizeMovement(updated));
    } catch (e) {
        console.error('POST /api/expenses/:id/confirm-cash-out', e);
        res.status(500).json({ error: e.message || 'Erro ao confirmar pagamento' });
    }
});

const MSG_DELETE_EXPENSE_HAS_SPLITS =
    'Não é possível excluir esta saída enquanto houver divisão aceita ou registro vinculado. Em «Dividir saída», remova as divisões que ainda não foram aceitas.';

app.delete('/api/expenses/:id', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const id = String(req.params.id ?? '').trim();
        const { rows: existingRows } = await query(
            `SELECT id FROM expenses WHERE id = $1 AND user_id = $2`,
            [id, uid]
        );
        const existing = existingRows[0] || null;
        if (!existing) return res.status(404).json({ error: 'Não encontrado' });

        const { rows: countRows } = await query(
            `SELECT COUNT(*)::int AS n FROM expense_split_requests WHERE source_expense_id = $1`,
            [id]
        );
        const n = countRows[0]?.n ?? 0;
        if (n > 0) {
            return res.status(409).json({
                error: MSG_DELETE_EXPENSE_HAS_SPLITS,
                code: 'EXPENSE_HAS_SPLIT_REQUESTS'
            });
        }

        await query(`DELETE FROM expenses WHERE id = $1 AND user_id = $2`, [id, uid]);
        // Para exclusão, o ledger precisaria de um recálculo total ou ajuste incremental.
        // Por simplicidade e para evitar centenas de registros, vamos apenas atualizar o snapshot.
        await safeUpsertBalanceSnapshot(uid);
        res.json({ ok: true });
    } catch (e) {
        console.error('DELETE /api/expenses/:id', e);
        res.status(500).json({ error: e.message || 'Erro ao excluir saída' });
    }
});

// --- Dívidas ---
app.get('/api/debts', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    const { rows } = await query(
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
    );
    res.json(rows);
});

app.post('/api/debts', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const data = debtPayloadFromBody(req.body, uid);
        const id = crypto.randomUUID();
        const { rows } = await query(
            `INSERT INTO debts (
                id, user_id, company, notes, is_closed,
                color_key, initial_amount, last_offer_discount_percent,
                created_at, updated_at
             )
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now(), now())
             RETURNING
                id,
                user_id AS "userId",
                company,
                notes,
                created_at AS "createdAt",
                updated_at AS "updatedAt",
                is_closed AS "isClosed",
                color_key AS "colorKey",
                initial_amount AS "initialAmount",
                last_offer_discount_percent AS "lastOfferDiscountPercent"`,
            [
                id,
                data.userId,
                data.company,
                data.notes,
                data.isClosed,
                data.colorKey,
                data.initialAmount,
                data.lastOfferDiscountPercent
            ]
        );
        res.json(rows[0]);
    } catch (e) {
        console.error('POST /api/debts', e);
        const code = e.statusCode || 500;
        res.status(code).json({ error: e.message || 'Erro ao criar dívida' });
    }
});

app.put('/api/debts/:id', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const { rows: existingRows } = await query(
            `SELECT
                id,
                user_id AS "userId",
                company,
                notes,
                is_closed AS "isClosed",
                color_key AS "colorKey",
                initial_amount AS "initialAmount",
                last_offer_discount_percent AS "lastOfferDiscountPercent"
             FROM debts
             WHERE id = $1 AND user_id = $2`,
            [req.params.id, uid]
        );
        const existing = existingRows[0] || null;
        if (!existing) return res.status(404).json({ error: 'Não encontrado' });
        const data = mergeDebtPayloadFromBody(req.body, uid, existing);
        const { rows: updatedRows } = await query(
            `UPDATE debts
             SET company = $3,
                 notes = $4,
                 is_closed = $5,
                 color_key = $6,
                 initial_amount = $7,
                 last_offer_discount_percent = $8,
                 updated_at = now()
             WHERE id = $1 AND user_id = $2
             RETURNING
                id,
                user_id AS "userId",
                company,
                notes,
                created_at AS "createdAt",
                updated_at AS "updatedAt",
                is_closed AS "isClosed",
                color_key AS "colorKey",
                initial_amount AS "initialAmount",
                last_offer_discount_percent AS "lastOfferDiscountPercent"`,
            [
                req.params.id,
                uid,
                data.company,
                data.notes,
                data.isClosed,
                data.colorKey,
                data.initialAmount,
                data.lastOfferDiscountPercent
            ]
        );
        res.json(updatedRows[0]);
    } catch (e) {
        console.error('PUT /api/debts/:id', e);
        const code = e.statusCode || 500;
        res.status(code).json({ error: e.message || 'Erro ao atualizar dívida' });
    }
});

app.delete('/api/debts/:id', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    const { rows: existingRows } = await query(
        `SELECT id FROM debts WHERE id = $1 AND user_id = $2`,
        [req.params.id, uid]
    );
    const existing = existingRows[0] || null;
    if (!existing) return res.status(404).json({ error: 'Não encontrado' });
    await withTransaction(async (client) => {
        await client.query(`DELETE FROM debt_updates WHERE debt_id = $1 AND user_id = $2`, [
            req.params.id,
            uid
        ]);
        await client.query(`DELETE FROM debts WHERE id = $1 AND user_id = $2`, [req.params.id, uid]);
    });
    res.json({ ok: true });
});

app.get('/api/debt-updates', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    const { rows } = await query(
        `SELECT
            id,
            user_id AS "userId",
            debt_id AS "debtId",
            date,
            amount,
            description,
            created_at AS "createdAt"
         FROM debt_updates
         WHERE user_id = $1
         ORDER BY date DESC`,
        [uid]
    );
    res.json(rows.map(normalizeMovement));
});

app.post('/api/debt-updates', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const data = debtUpdatePayloadFromBody(req.body, uid);
        const { rows: debtRows } = await query(`SELECT id FROM debts WHERE id = $1 AND user_id = $2`, [
            data.debtId,
            uid
        ]);
        if (!debtRows[0]) return res.status(400).json({ error: 'Dívida inválida' });

        const result = await withTransaction(async (client) => {
            const id = crypto.randomUUID();
            const { rows: updRows } = await client.query(
                `INSERT INTO debt_updates (id, user_id, debt_id, date, amount, description, created_at)
                 VALUES ($1,$2,$3,$4,$5,$6, now())
                 RETURNING
                    id,
                    user_id AS "userId",
                    debt_id AS "debtId",
                    date,
                    amount,
                    description,
                    created_at AS "createdAt"`,
                [id, data.userId, data.debtId, data.date, data.amount, data.description]
            );
            await client.query(`UPDATE debts SET updated_at = now() WHERE id = $1 AND user_id = $2`, [
                data.debtId,
                uid
            ]);
            return updRows[0];
        });
        res.json(normalizeMovement(result));
    } catch (e) {
        console.error('POST /api/debt-updates', e);
        const code = e.statusCode || 500;
        res.status(code).json({ error: e.message || 'Erro ao criar atualização' });
    }
});

app.put('/api/debt-updates/:id', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const { rows: existingRows } = await query(
            `SELECT id, debt_id AS "debtId" FROM debt_updates WHERE id = $1 AND user_id = $2`,
            [req.params.id, uid]
        );
        const existing = existingRows[0] || null;
        if (!existing) return res.status(404).json({ error: 'Não encontrado' });
        const data = debtUpdatePayloadFromBody({ ...req.body, debtId: existing.debtId }, uid);

        const updated = await withTransaction(async (client) => {
            const { rows: updatedRows } = await client.query(
                `UPDATE debt_updates
                 SET date = $3, amount = $4, description = $5
                 WHERE id = $1 AND user_id = $2
                 RETURNING
                    id,
                    user_id AS "userId",
                    debt_id AS "debtId",
                    date,
                    amount,
                    description,
                    created_at AS "createdAt"`,
                [req.params.id, uid, data.date, data.amount, data.description]
            );
            await client.query(`UPDATE debts SET updated_at = now() WHERE id = $1 AND user_id = $2`, [
                existing.debtId,
                uid
            ]);
            return updatedRows[0];
        });

        res.json(normalizeMovement(updated));
    } catch (e) {
        console.error('PUT /api/debt-updates/:id', e);
        const code = e.statusCode || 500;
        res.status(code).json({ error: e.message || 'Erro ao atualizar atualização' });
    }
});

app.delete('/api/debt-updates/:id', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    const { rows: existingRows } = await query(
        `SELECT id, debt_id AS "debtId" FROM debt_updates WHERE id = $1 AND user_id = $2`,
        [req.params.id, uid]
    );
    const existing = existingRows[0] || null;
    if (!existing) return res.status(404).json({ error: 'Não encontrado' });
    await withTransaction(async (client) => {
        await client.query(`DELETE FROM debt_updates WHERE id = $1 AND user_id = $2`, [
            req.params.id,
            uid
        ]);
        await client.query(`UPDATE debts SET updated_at = now() WHERE id = $1 AND user_id = $2`, [
            existing.debtId,
            uid
        ]);
    });
    res.json({ ok: true });
});

app.post('/api/gains', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const base = gainPayloadFromBody(req.body, uid);
        await assertAccountBelongsToUser(base.accountId, uid);
        const trace = movementTraceFromRequest(req, req.body);

        const wantRecurring = bodyWantsRecurring(req.body) || queryWantsRecurring(req);
        if (wantRecurring) {
            if (trace.externalRef) {
                return res.status(400).json({ error: 'externalRef não suportado em série recorrente de entradas' });
            }
            const dates = monthDatesThroughDecemberSameYear(base.date);
            if (dates.length === 0) throw httpMovementError('Data inválida para recorrência');
            const groupId = crypto.randomUUID();
            const rows = dates.map((date) => ({
                userId: uid,
                accountId: base.accountId,
                category: base.category,
                subcategory: base.subcategory,
                amount: base.amount,
                description: base.description,
                date,
                isPaid: base.isPaid,
                recurrenceGroupId: groupId,
                relatedExpenseId: null
            }));
            await withTransaction(async (client) => {
                for (const r of rows) {
                    const refG = await referenceOnlyForUserMovement(r.userId, r.date);
                    await client.query(
                        `INSERT INTO gains (
                            id, user_id, account_id, category, subcategory, amount, description,
                            date, is_paid, recurrence_group_id, related_expense_id, reference_only, source
                         ) VALUES (
                            $1,$2,$3,$4,$5,$6,$7,
                            $8,$9,$10,$11,$12,$13
                         )`,
                        [
                            crypto.randomUUID(),
                            r.userId,
                            r.accountId,
                            r.category,
                            r.subcategory,
                            r.amount,
                            r.description,
                            r.date,
                            r.isPaid,
                            r.recurrenceGroupId,
                            null,
                            refG,
                            trace.source
                        ]
                    );
                }
            });
            await safeUpsertBalanceSnapshot(uid);
            return res.json({
                ok: true,
                recurring: true,
                count: rows.length,
                recurrenceGroupId: groupId
            });
        }

        const refGainMain = await referenceOnlyForUserMovement(uid, base.date);
        const id = crypto.randomUUID();
        const { rows: gainRows } = await query(
            `INSERT INTO gains (
                id, user_id, account_id, category, subcategory, amount, description,
                date, is_paid, recurrence_group_id, related_expense_id, reference_only,
                source, external_ref, receipt_url
             ) VALUES (
                $1,$2,$3,$4,$5,$6,$7,
                $8,$9,$10,$11,$12,
                $13,$14,$15
             )
             RETURNING
                id,
                user_id AS "userId",
                account_id AS "accountId",
                category,
                subcategory,
                amount,
                description,
                date,
                is_paid AS "isPaid",
                recurrence_group_id AS "recurrenceGroupId",
                related_expense_id AS "relatedExpenseId",
                reference_only AS "referenceOnly",
                source,
                external_ref AS "externalRef",
                receipt_url AS "receiptUrl"`,
            [
                id,
                base.userId,
                base.accountId,
                base.category,
                base.subcategory,
                base.amount,
                base.description,
                base.date,
                base.isPaid,
                base.recurrenceGroupId ?? null,
                base.relatedExpenseId ?? null,
                refGainMain,
                trace.source,
                trace.externalRef,
                trace.receiptUrl
            ]
        );
        const row = gainRows[0];
        await addLedgerEntryForMovement(uid, row, 'gain');
        await safeUpsertBalanceSnapshot(uid);
        res.json(normalizeMovement(row));
    } catch (e) {
        console.error('POST /api/gains', e);
        if (isExternalRefUniqueViolation(e)) {
            return res.status(409).json({ error: 'Já existe entrada com este externalRef para o usuário' });
        }
        const code = e.statusCode || 500;
        res.status(code).json({ error: e.message || 'Erro ao criar entrada' });
    }
});

const putGainHandler = async (req, res) => {
    try {
        const uid = req.session.userId;
        const { rows: existingRows } = await query(
            `SELECT
                recurrence_group_id AS "recurrenceGroupId",
                related_expense_id AS "relatedExpenseId",
                description,
                category,
                subcategory,
                account_id AS "accountId",
                date
             FROM gains
             WHERE id = $1 AND user_id = $2`,
            [req.params.id, uid]
        );
        const existing = existingRows[0] || null;
        if (!existing) return res.status(404).json({ error: 'Não encontrado' });
        const data = gainPayloadFromBody(req.body, uid);
        await assertAccountBelongsToUser(data.accountId, uid);
        data.recurrenceGroupId = existing.recurrenceGroupId;
        if (!('relatedExpenseId' in (req.body || {}))) {
            data.relatedExpenseId = existing.relatedExpenseId;
        }
        const refGainPut = await referenceOnlyForUserMovement(uid, data.date);
        const { rows: updatedRows } = await query(
            `UPDATE gains
             SET
                account_id = $3,
                category = $4,
                subcategory = $5,
                amount = $6,
                description = $7,
                date = $8,
                is_paid = $9,
                recurrence_group_id = $10,
                related_expense_id = $11,
                reference_only = $12
             WHERE id = $1 AND user_id = $2
             RETURNING
                id,
                user_id AS "userId",
                account_id AS "accountId",
                category,
                subcategory,
                amount,
                description,
                date,
                is_paid AS "isPaid",
                recurrence_group_id AS "recurrenceGroupId",
                related_expense_id AS "relatedExpenseId",
                reference_only AS "referenceOnly"`,
            [
                req.params.id,
                uid,
                data.accountId,
                data.category,
                data.subcategory,
                data.amount,
                data.description,
                data.date,
                data.isPaid,
                data.recurrenceGroupId,
                data.relatedExpenseId ?? null,
                refGainPut
            ]
        );
        const updated = updatedRows[0];
        if (updated) await addLedgerEntryForMovement(uid, updated, 'gain');

        const recurrenceScope = parseRecurrenceEditScope(req.body);
        const recurrenceGroupId =
            existing.recurrenceGroupId != null ? String(existing.recurrenceGroupId).trim() : '';
        if (updated && recurrenceScope !== 'one' && recurrenceGroupId) {
            const anchorDate = data.date instanceof Date ? data.date : new Date(data.date);
            const siblingSets = [];
            const siblingParams = [];
            let si = 1;
            function addSiblingSet(sqlKey, value) {
                siblingSets.push(`${sqlKey} = $${si++}`);
                siblingParams.push(value);
            }
            addSiblingSet('account_id', data.accountId);
            addSiblingSet('category', data.category);
            addSiblingSet('subcategory', data.subcategory);
            addSiblingSet('amount', data.amount);
            addSiblingSet('description', data.description);
            addSiblingSet('is_paid', data.isPaid);

            const uidIdx = si++;
            const gidIdx = si++;
            const anchorIdIdx = si++;
            siblingParams.push(uid, recurrenceGroupId, req.params.id);
            let dateClause = '';
            if (recurrenceScope === 'future' && !Number.isNaN(anchorDate.getTime())) {
                dateClause = ` AND date >= $${si++}`;
                siblingParams.push(anchorDate);
            }
            await query(
                `UPDATE gains
                 SET ${siblingSets.join(', ')}
                 WHERE user_id = $${uidIdx}
                   AND recurrence_group_id = $${gidIdx}
                   AND id <> $${anchorIdIdx}${dateClause}`,
                siblingParams
            );
        } else if (updated && recurrenceScope !== 'one') {
            const anchorDate = data.date instanceof Date ? data.date : new Date(data.date);
            const siblingSets = [];
            const siblingParams = [];
            let si = 1;
            function addGainLegacySet(sqlKey, value) {
                siblingSets.push(`${sqlKey} = $${si++}`);
                siblingParams.push(value);
            }
            addGainLegacySet('account_id', data.accountId);
            addGainLegacySet('category', data.category);
            addGainLegacySet('subcategory', data.subcategory);
            addGainLegacySet('amount', data.amount);
            addGainLegacySet('description', data.description);
            addGainLegacySet('is_paid', data.isPaid);

            const uidIdx = si++;
            const descIdx = si++;
            const catIdx = si++;
            const subIdx = si++;
            const accIdx = si++;
            const anchorIdIdx = si++;
            siblingParams.push(
                uid,
                existing.description,
                existing.category,
                existing.subcategory ?? '',
                existing.accountId,
                req.params.id
            );
            let dateClause = '';
            if (recurrenceScope === 'future' && !Number.isNaN(anchorDate.getTime())) {
                dateClause = ` AND date >= $${si++}`;
                siblingParams.push(anchorDate);
            }
            await query(
                `UPDATE gains
                 SET ${siblingSets.join(', ')}
                 WHERE user_id = $${uidIdx}
                   AND description = $${descIdx}
                   AND category = $${catIdx}
                   AND COALESCE(subcategory, '') = $${subIdx}
                   AND account_id = $${accIdx}
                   AND recurrence_group_id IS NULL
                   AND id <> $${anchorIdIdx}${dateClause}`,
                siblingParams
            );
        }

        await safeUpsertBalanceSnapshot(uid);
        res.json(normalizeMovement(updated));
    } catch (e) {
        console.error('PUT /api/gains', e);
        const code = e.statusCode || 500;
        res.status(code).json({ error: e.message || 'Erro ao atualizar entrada' });
    }
};

/**
 * Edição em lote: apenas campos em `patch` são alterados nas entradas cujos `ids`
 * pertencem ao utilizador ({ accountId?, category?, subcategory?, isPaid? }).
 * Registrada antes de `/api/gains/:id` — senão `id === "batch"` captura o PATCH.
 */
app.patch('/api/gains/batch', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const rawIds = req.body?.ids;
        const patchRaw = req.body?.patch && typeof req.body.patch === 'object' ? req.body.patch : null;
        if (!Array.isArray(rawIds) || rawIds.length === 0 || !patchRaw) {
            return res.status(400).json({ error: 'Envie ids (array) e patch (objeto)' });
        }
        const ids = [...new Set(rawIds.map((x) => String(x ?? '').trim()).filter(Boolean))].slice(0, 150);
        if (ids.length === 0) {
            return res.status(400).json({ error: 'Nenhum id válido' });
        }

        const patchApplied = {};
        const accIn = patchRaw.accountId != null ? String(patchRaw.accountId).trim() : '';
        if (accIn) patchApplied.accountId = accIn;
        if ('isPaid' in patchRaw)
            patchApplied.isPaid =
                patchRaw.isPaid === true ||
                patchRaw.isPaid === 'true' ||
                patchRaw.isPaid === 1 ||
                patchRaw.isPaid === '1';
        if ('category' in patchRaw && patchRaw.category != null) {
            const c = String(patchRaw.category).trim();
            if (c) patchApplied.category = c;
        }
        if ('subcategory' in patchRaw) {
            const s = patchRaw.subcategory;
            if (s === null || s === '') patchApplied.subcategory = null;
            else {
                const t = String(s).trim();
                patchApplied.subcategory = t || null;
            }
        }

        if (Object.keys(patchApplied).length === 0) {
            return res.status(400).json({ error: 'Nenhum campo para atualizar em patch' });
        }

        if (patchApplied.accountId) await assertAccountBelongsToUser(patchApplied.accountId, uid);

        let modified = 0;
        for (const id of ids) {
            const { rows: selRows } = await query(
                `SELECT
                    id,
                    user_id AS "userId",
                    account_id AS "accountId",
                    category,
                    subcategory,
                    amount,
                    description,
                    date,
                    is_paid AS "isPaid",
                    recurrence_group_id AS "recurrenceGroupId",
                    related_expense_id AS "relatedExpenseId",
                    reference_only AS "referenceOnly"
                 FROM gains
                 WHERE id = $1 AND user_id = $2`,
                [id, uid]
            );
            const ex = selRows[0] || null;
            if (!ex) continue;

            const merged = { ...ex };
            if ('accountId' in patchApplied) merged.accountId = patchApplied.accountId;
            if ('isPaid' in patchApplied) merged.isPaid = patchApplied.isPaid;
            if ('category' in patchApplied) {
                merged.category = patchApplied.category;
                if (!('subcategory' in patchApplied)) merged.subcategory = null;
            }
            if ('subcategory' in patchApplied) merged.subcategory = patchApplied.subcategory;

            await assertAccountBelongsToUser(merged.accountId, uid);
            const refGainPut = await referenceOnlyForUserMovement(uid, merged.date);

            const { rows: updatedRows } = await query(
                `UPDATE gains
                 SET
                    account_id = $3,
                    category = $4,
                    subcategory = $5,
                    amount = $6,
                    description = $7,
                    date = $8,
                    is_paid = $9,
                    recurrence_group_id = $10,
                    related_expense_id = $11,
                    reference_only = $12
                 WHERE id = $1 AND user_id = $2
                 RETURNING
                    id,
                    user_id AS "userId",
                    account_id AS "accountId",
                    category,
                    subcategory,
                    amount,
                    description,
                    date,
                    is_paid AS "isPaid",
                    recurrence_group_id AS "recurrenceGroupId",
                    related_expense_id AS "relatedExpenseId",
                    reference_only AS "referenceOnly"`,
                [
                    id,
                    uid,
                    merged.accountId,
                    merged.category,
                    merged.subcategory ?? null,
                    merged.amount,
                    merged.description,
                    merged.date,
                    merged.isPaid,
                    merged.recurrenceGroupId ?? null,
                    merged.relatedExpenseId ?? null,
                    refGainPut
                ]
            );
            const updated = updatedRows[0];
            if (updated) {
                await addLedgerEntryForMovement(uid, updated, 'gain');
                modified += 1;
            }
        }

        await safeUpsertBalanceSnapshot(uid);
        res.json({ modified, requested: ids.length });
    } catch (e) {
        console.error('PATCH /api/gains/batch', e);
        const code = e.statusCode || 500;
        res.status(code).json({ error: e.message || 'Erro ao atualizar entradas em lote' });
    }
});

app.put('/api/gains/:id', requireAuth, putGainHandler);
app.patch('/api/gains/:id', requireAuth, putGainHandler);

app.delete('/api/gains/:id', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const gainId = String(req.params.id ?? '').trim();
        if (!gainId) return res.status(400).json({ error: 'ID inválido' });

        const { rows: existingRows } = await query(
            `SELECT id, category, description, related_expense_id AS "relatedExpenseId"
             FROM gains
             WHERE id = $1 AND user_id = $2`,
            [gainId, uid]
        );
        const existing = existingRows[0] || null;
        if (!existing) return res.status(404).json({ error: 'Não encontrado' });

        // Bloqueia remoção de extornos gerados por split (FK em expense_split_requests.created_gain_id).
        const { rows: refRows } = await query(
            `SELECT id
             FROM expense_split_requests
             WHERE created_gain_id = $1
             LIMIT 1`,
            [gainId]
        );
        if (refRows[0]) {
            return res.status(409).json({
                error: 'Esta entrada foi gerada por um split e não pode ser excluída.',
                code: 'GAIN_LINKED_TO_SPLIT'
            });
        }

        await query(`DELETE FROM gains WHERE id = $1 AND user_id = $2`, [gainId, uid]);
        // Para exclusão, o ledger precisaria de um recálculo total ou ajuste incremental negativo.
        // Por simplicidade e para evitar centenas de registros, vamos apenas atualizar o snapshot.
        await safeUpsertBalanceSnapshot(uid);
        res.json({ ok: true });
    } catch (e) {
        console.error('DELETE /api/gains/:id', e);
        res.status(500).json({ error: e.message || 'Erro ao excluir entrada' });
    }
});

const ACCOUNT_FIELDS = new Set([
    'name',
    'type',
    'initialBalance',
    'holderName',
    'holderUserId',
    'plasticTone',
    'plasticColor',
    'limit',
    'closeDay',
    'dueDay',
    'linkedAccountId',
    'walletFunctions',
    'isPrimaryCash'
]);

function accountPayloadFromBody(body, uid) {
    const data = { userId: uid };
    for (const key of ACCOUNT_FIELDS) {
        if (!Object.prototype.hasOwnProperty.call(body, key)) continue;
        let v = body[key];
        if (key === 'linkedAccountId') {
            if (v === null || v === undefined || v === '') {
                data.linkedAccountId = null;
            } else {
                data.linkedAccountId = String(v).trim();
            }
            continue;
        }
        if (key === 'closeDay' || key === 'dueDay') {
            if (v === null || v === undefined || v === '') continue;
            const n = parseInt(String(v), 10);
            if (Number.isFinite(n)) data[key] = n;
            continue;
        }
        /* Saldo e limite podem ser 0; string vazia conta como 0 */
        if (key === 'initialBalance' || key === 'limit') {
            if (v === null || v === undefined || v === '') {
                data[key] = 0;
            } else {
                const n = parseFloat(String(v));
                if (Number.isFinite(n)) data[key] = n;
            }
            continue;
        }
        if (key === 'holderName') {
            if (v == null || v === '') {
                data.holderName = null;
            } else {
                const s = String(v).trim();
                data.holderName = s === '' ? null : s;
            }
            continue;
        }
        if (key === 'holderUserId') {
            if (v == null || v === '') {
                data.holderUserId = null;
            } else {
                data.holderUserId = String(v).trim();
            }
            continue;
        }
        if (key === 'plasticTone' || key === 'plasticColor') {
            if (v === null || v === undefined || v === '') {
                data[key] = null;
            } else {
                const s = String(v).trim();
                data[key] = s === '' ? null : s;
            }
            continue;
        }
        if (key === 'walletFunctions') {
            if (!Array.isArray(v)) {
                data.walletFunctions = [];
            } else {
                data.walletFunctions = v.map((x) => String(x).trim()).filter(Boolean);
            }
            continue;
        }
        if (key === 'isPrimaryCash') {
            data.isPrimaryCash = v === true || v === 'true' || v === 1 || v === '1';
            continue;
        }
        if (v === null || v === '') continue;
        if (key === 'name' || key === 'type') {
            data[key] = String(v).trim();
        } else {
            data[key] = typeof v === 'string' ? v.trim() : v;
        }
    }
    if (!data.name || !data.type) {
        const err = new Error('Nome e tipo são obrigatórios');
        err.statusCode = 400;
        throw err;
    }
    const plasticType =
        data.type === 'cartao_credito' ||
        data.type === 'cartao_debito' ||
        data.type === 'vale_alimentacao' ||
        data.type === 'vale_refeicao';
    if (!plasticType) {
        delete data.linkedAccountId;
    }
    return data;
}

const BENEFIT_INSTITUTION_TYPES = new Set(['alimentacao', 'refeicao']);
const BANK_PLASTIC_TYPES = new Set(['cartao_credito', 'cartao_debito']);
const BENEFIT_PLASTIC_TYPES = new Set(['vale_alimentacao', 'vale_refeicao']);

function isLinkedPlasticAccountType(type) {
    return BANK_PLASTIC_TYPES.has(type) || BENEFIT_PLASTIC_TYPES.has(type);
}

async function assertCardLinkedAccountValid(uid, accountIdOrNull, type, linkedAccountId) {
    if (!isLinkedPlasticAccountType(type)) return;
    if (!linkedAccountId) {
        const err = new Error('O plástico exige uma instituição vinculada na Carteira.');
        err.statusCode = 400;
        throw err;
    }
    if (accountIdOrNull && linkedAccountId === accountIdOrNull) {
        const err = new Error('O cartão não pode estar vinculado a si mesmo.');
        err.statusCode = 400;
        throw err;
    }
    const { rows: linkedRows } = await query(
        `SELECT id, type FROM accounts a WHERE a.id = $1 AND ${accountsVisibleToUserSql(2)} LIMIT 1`,
        [linkedAccountId, uid]
    );
    const linked = linkedRows[0] || null;
    if (!linked) {
        const err = new Error('Conta vinculada inválida.');
        err.statusCode = 400;
        throw err;
    }
    if (isLinkedPlasticAccountType(linked.type)) {
        const err = new Error('Vincule à instituição (conta), não a outro plástico.');
        err.statusCode = 400;
        throw err;
    }
    if (BANK_PLASTIC_TYPES.has(type) && BENEFIT_INSTITUTION_TYPES.has(linked.type)) {
        const err = new Error(
            'Cartão bancário não pode vincular a conta de alimentação e refeição. Use os vales da instituição.'
        );
        err.statusCode = 400;
        throw err;
    }
    if (BENEFIT_PLASTIC_TYPES.has(type) && !BENEFIT_INSTITUTION_TYPES.has(linked.type)) {
        const err = new Error('Vale alimentação/refeição só vincula a uma conta de benefício na Carteira.');
        err.statusCode = 400;
        throw err;
    }
}

// --- Accounts ---
app.post('/api/accounts', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const householdId = await ensureHouseholdForUser(uid);
        const data = accountPayloadFromBody(req.body, uid);
        const holderUserId = await validateHolderUserId(
            data.holderUserId ?? req.body?.holderUserId ?? uid,
            uid
        );
        data.holderUserId = holderUserId;
        const holderUser = await query(`SELECT name FROM users WHERE id = $1`, [holderUserId]);
        if (!data.holderName && holderUser.rows[0]?.name) {
            data.holderName = holderUser.rows[0].name;
        }
        await assertCardLinkedAccountValid(uid, null, data.type, data.linkedAccountId);
        if (data.isPrimaryCash === true && !isCashBalanceAccountType(data.type)) {
            const err = new Error(
                'Conta principal precisa ser corrente, poupança, dinheiro ou carteira digital compatível.'
            );
            err.statusCode = 400;
            throw err;
        }
        await assertAccountUniquenessInHousehold(uid, {
            name: data.name,
            type: data.type,
            holderUserId: data.holderUserId,
            userId: uid,
            linkedAccountId: data.linkedAccountId ?? null
        });
        const id = crypto.randomUUID();
        const walletFns = JSON.stringify(data.walletFunctions ?? []);
        const primaryCash = data.isPrimaryCash === true;
        await query(
            `INSERT INTO accounts (
                id, user_id, household_id, holder_user_id, name, type, initial_balance, holder_name,
                plastic_tone, plastic_color, "limit", close_day, due_day, linked_account_id,
                wallet_functions, is_primary_cash
             ) VALUES (
                $1,$2,$3,$4,$5,$6,$7,$8,
                $9,$10,$11,$12,$13,$14,
                $15::jsonb,$16
             )`,
            [
                id,
                uid,
                householdId,
                holderUserId,
                data.name,
                data.type,
                data.initialBalance ?? 0,
                data.holderName ?? null,
                data.plasticTone ?? null,
                data.plasticColor ?? null,
                data.limit ?? null,
                data.closeDay ?? null,
                data.dueDay ?? null,
                data.linkedAccountId ?? null,
                walletFns,
                primaryCash
            ]
        );
        if (primaryCash) {
            await clearOtherPrimaryCashAccounts(uid, id);
        }
        await ensureLinkedPlastics(uid, id);
        const account = await fetchAccountByIdForUser(id, uid);
        await safeUpsertBalanceSnapshot(uid);
        res.json(account);
    } catch (e) {
        console.error('POST /api/accounts', e);
        const code = e.statusCode || 500;
        res.status(code).json({ error: e.message || 'Erro ao criar conta' });
    }
});

app.put('/api/accounts/:id', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const { rows: existingRows } = await query(
            `SELECT
                id,
                name,
                type,
                holder_user_id AS "holderUserId",
                linked_account_id AS "linkedAccountId"
             FROM accounts a
             WHERE a.id = $1 AND ${accountsVisibleToUserSql(2)}`,
            [req.params.id, uid]
        );
        const existing = existingRows[0] || null;
        if (!existing) return res.status(404).json({ error: 'Não encontrado' });
        const data = accountPayloadFromBody(req.body, uid);
        if (data.holderUserId !== undefined && data.holderUserId !== null) {
            data.holderUserId = await validateHolderUserId(data.holderUserId, uid);
            const holderUser = await query(`SELECT name FROM users WHERE id = $1`, [data.holderUserId]);
            if (holderUser.rows[0]?.name) data.holderName = holderUser.rows[0].name;
        }
        const mergedType = data.type !== undefined ? data.type : existing.type;
        const mergedLinked =
            data.linkedAccountId !== undefined ? data.linkedAccountId : existing.linkedAccountId;
        if (data.isPrimaryCash === true && !isCashBalanceAccountType(mergedType)) {
            const err = new Error(
                'Conta principal precisa ser corrente, poupança, dinheiro ou carteira digital compatível.'
            );
            err.statusCode = 400;
            throw err;
        }
        await assertCardLinkedAccountValid(uid, req.params.id, mergedType, mergedLinked);
        await assertAccountUniquenessInHousehold(
            uid,
            {
                name: data.name !== undefined ? data.name : existing.name,
                type: mergedType,
                holderUserId:
                    data.holderUserId !== undefined
                        ? data.holderUserId
                        : (existing.holderUserId ?? uid),
                userId: uid,
                linkedAccountId: mergedLinked ?? null
            },
            req.params.id
        );
        if (!isLinkedPlasticAccountType(mergedType)) {
            data.linkedAccountId = null;
        }
        const sets = [];
        const params = [];
        let i = 1;
        function addSet(col, val) {
            sets.push(`${col} = $${i++}`);
            params.push(val);
        }
        if (data.name !== undefined) addSet('name', data.name);
        if (data.type !== undefined) addSet('type', data.type);
        if (data.initialBalance !== undefined) addSet('initial_balance', data.initialBalance);
        if (data.holderName !== undefined) addSet('holder_name', data.holderName);
        if (data.holderUserId !== undefined) addSet('holder_user_id', data.holderUserId);
        if (data.plasticTone !== undefined) addSet('plastic_tone', data.plasticTone);
        if (data.plasticColor !== undefined) addSet('plastic_color', data.plasticColor);
        if (data.limit !== undefined) addSet('"limit"', data.limit);
        if (data.closeDay !== undefined) addSet('close_day', data.closeDay);
        if (data.dueDay !== undefined) addSet('due_day', data.dueDay);
        if (data.linkedAccountId !== undefined) addSet('linked_account_id', data.linkedAccountId);
        if (data.walletFunctions !== undefined) {
            sets.push(`wallet_functions = $${i++}::jsonb`);
            params.push(JSON.stringify(data.walletFunctions ?? []));
        }
        if (data.isPrimaryCash !== undefined) addSet('is_primary_cash', Boolean(data.isPrimaryCash));

        const idIdx = i++;
        const uidIdx = i++;
        params.push(req.params.id, uid);
        await query(
            `UPDATE accounts a
             SET ${sets.join(', ')}
             WHERE a.id = $${idIdx} AND ${accountsVisibleToUserSql(uidIdx)}`,
            params
        );
        const updated = await fetchAccountByIdForUser(req.params.id, uid);
        if (!updated) return res.status(404).json({ error: 'Não encontrado' });
        if (data.isPrimaryCash === true) {
            await clearOtherPrimaryCashAccounts(uid, updated.id);
            await query(`UPDATE users SET balance_offset = 0 WHERE id = $1`, [uid]);
        }
        await ensureLinkedPlastics(uid, req.params.id);
        const fresh = await fetchAccountByIdForUser(req.params.id, uid);
        await safeUpsertBalanceSnapshot(uid);
        res.json(fresh ?? updated);
    } catch (e) {
        console.error('PUT /api/accounts', e);
        const code = e.statusCode || 500;
        res.status(code).json({ error: e.message || 'Erro ao atualizar conta' });
    }
});

app.delete('/api/accounts/:id', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    const { rows: existingRows } = await query(
        `SELECT id FROM accounts a WHERE a.id = $1 AND ${accountsVisibleToUserSql(2)}`,
        [req.params.id, uid]
    );
    const existing = existingRows[0] || null;
    if (!existing) return res.status(404).json({ error: 'Não encontrado' });
    
    await withTransaction(async (client) => {
        await client.query(`DELETE FROM expenses WHERE account_id = $1`, [req.params.id]);
        await client.query(`DELETE FROM gains WHERE account_id = $1`, [req.params.id]);

        await client.query(`UPDATE cofrinho_applications SET account_id = NULL WHERE account_id = $1`, [
            req.params.id
        ]);
        await client.query(`UPDATE accounts SET linked_account_id = NULL WHERE linked_account_id = $1`, [
            req.params.id
        ]);
        await client.query(`DELETE FROM accounts WHERE id = $1`, [req.params.id]);
    });
    await safeUpsertBalanceSnapshot(uid);
    res.json({ ok: true });
});

// --- Profile ---
app.get('/api/profile', requireAuth, async (req, res) => {
    const { rows } = await query(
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
            balance_offset AS "balanceOffset"
         FROM users
         WHERE id = $1`,
        [req.session.userId]
    );
    const u = rows[0] || null;
    if (!u) return res.status(404).json({ error: 'Não encontrado' });
    res.json(normalizeUserDoc(userSafe(u)));
});

app.patch('/api/profile', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    const { rows: userRows } = await query(
        `SELECT
            id,
            password_hash AS "passwordHash",
            name,
            currency,
            profile_photo_url AS "profilePhotoURL",
            finance_preferences AS "financePreferences"
         FROM users
         WHERE id = $1`,
        [uid]
    );
    const u = userRows[0] || null;
    if (!u) return res.status(404).json({ error: 'Usuário não encontrado' });
    const { name, currency, profilePhotoURL, financePreferences } = req.body || {};
    
    const data = {};
    if (name !== undefined) data.name = String(name).trim();
    if (currency !== undefined) data.currency = currency;
    if (profilePhotoURL === null) data.profilePhotoURL = null;
    else if (profilePhotoURL !== undefined) data.profilePhotoURL = profilePhotoURL;
    if (financePreferences !== undefined) {
        if (financePreferences === null || financePreferences === '') {
            data.financePreferences = null;
        } else {
            data.financePreferences = JSON.stringify(
                mergeFinancePreferences(u.financePreferences, financePreferences)
            );
        }
    }
    
    const sets = [];
    const params = [];
    let i = 1;
    function addSet(col, val) {
        sets.push(`${col} = $${i++}`);
        params.push(val);
    }
    if (data.name !== undefined) addSet('name', data.name);
    if (data.currency !== undefined) addSet('currency', data.currency);
    if (data.profilePhotoURL !== undefined) addSet('profile_photo_url', data.profilePhotoURL);
    if (data.financePreferences !== undefined) addSet('finance_preferences', data.financePreferences);

    if (sets.length === 0) {
        return res.json(userSafe(u));
    }

    params.push(uid);
    const { rows: updatedRows } = await query(
        `UPDATE users
         SET ${sets.join(', ')}
         WHERE id = $${i++}
         RETURNING
            id,
            email,
            name,
            created_at AS "createdAt",
            currency,
            has_completed_tour AS "hasCompletedTour",
            profile_photo_url AS "profilePhotoURL",
            role,
            finance_preferences AS "financePreferences",
            balance_offset AS "balanceOffset"`,
        params
    );
    res.json(userSafe(updatedRows[0]));
});

app.post('/api/profile/balance', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const { balance } = req.body || {};
        if (balance === undefined || balance === null) {
            return res.status(400).json({ error: 'Saldo é obrigatório' });
        }
        await setManualBalance(uid, balance);
        res.json({ ok: true, balance });
    } catch (e) {
        console.error('POST /api/profile/balance', e);
        res.status(500).json({ error: 'Erro ao atualizar saldo' });
    }
});

app.post('/api/profile/password/verify', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    const { rows } = await query(
        `SELECT id, password_hash AS "passwordHash" FROM users WHERE id = $1`,
        [uid]
    );
    const u = rows[0] || null;
    const { currentPassword } = req.body || {};
    if (!u || !bcrypt.compareSync(String(currentPassword || ''), u.passwordHash)) {
        return res.status(400).json({ code: 'auth/wrong-password', error: 'Senha atual incorreta' });
    }
    res.json({ ok: true });
});

app.post('/api/profile/password', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    const { rows } = await query(
        `SELECT id, password_hash AS "passwordHash" FROM users WHERE id = $1`,
        [uid]
    );
    const u = rows[0] || null;
    const { currentPassword, newPassword } = req.body || {};
    if (!u || !bcrypt.compareSync(String(currentPassword || ''), u.passwordHash)) {
        return res.status(400).json({ code: 'auth/wrong-password', error: 'Senha atual incorreta' });
    }
    if (!newPassword || newPassword.length < 6) {
        return res.status(400).json({ code: 'auth/weak-password', error: 'Senha fraca' });
    }
    const passwordHash = bcrypt.hashSync(newPassword, 10);
    await query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [uid, passwordHash]);
    res.json({ ok: true });
});

app.post('/api/upload', requireAuth, upload.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Arquivo ausente' });
    const folder = path.basename(path.dirname(req.file.path));
    const url = `/uploads/${folder}/${req.file.filename}`;
    res.json({ url });
});

// --- Categories and Subcategories ---
app.get('/api/categories', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const typeRaw = String(req.query?.type ?? '').trim().toUpperCase();
        const typeFilter = typeRaw === 'GAIN' || typeRaw === 'EXPENSE' ? typeRaw : null;
        const catParams = [uid];
        let catSql = `
                SELECT
                    id,
                    user_id AS "userId",
                    name,
                    type,
                    is_default AS "isDefault",
                    created_at AS "createdAt",
                    updated_at AS "updatedAt"
                 FROM categories
                 WHERE user_id = $1`;
        if (typeFilter) {
            catParams.push(typeFilter);
            catSql += ` AND type = $${catParams.length}`;
        }
        catSql += ` ORDER BY name ASC`;
        const [catRes, subRes] = await Promise.all([
            query(catSql, catParams),
            query(
                `SELECT
                    id,
                    user_id AS "userId",
                    category_id AS "categoryId",
                    name,
                    is_default AS "isDefault",
                    created_at AS "createdAt",
                    updated_at AS "updatedAt"
                 FROM subcategories
                 WHERE user_id = $1
                 ORDER BY name ASC`,
                [uid]
            )
        ]);
        const categories = catRes.rows.map((c) => ({ ...c, subcategories: [] }));
        const byCat = new Map(categories.map((c) => [c.id, c]));
        for (const s of subRes.rows) {
            const cat = byCat.get(s.categoryId);
            if (cat) cat.subcategories.push(s);
        }
        res.json(categories);
    } catch (e) {
        console.error('GET /api/categories', e);
        res.status(500).json({ error: e.message || 'Erro ao listar categorias' });
    }
});

app.post('/api/categories', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const { name, type } = req.body || {};
        if (!name || !String(name).trim()) {
            return res.status(400).json({ error: 'Nome da categoria é obrigatório' });
        }
        const categoryType = type === 'GAIN' ? 'GAIN' : 'EXPENSE';

        const n = String(name).trim();
        const { rows: existingRows } = await query(
            `SELECT id FROM categories WHERE user_id = $1 AND name = $2 LIMIT 1`,
            [uid, n]
        );
        if (existingRows[0]) return res.status(409).json({ error: 'Categoria já existe' });

        const id = crypto.randomUUID();
        const { rows } = await query(
            `INSERT INTO categories (id, user_id, name, type, is_default, created_at, updated_at)
             VALUES ($1,$2,$3,$4,false, now(), now())
             RETURNING
                id,
                user_id AS "userId",
                name,
                type,
                is_default AS "isDefault",
                created_at AS "createdAt",
                updated_at AS "updatedAt"`,
            [id, uid, n, categoryType]
        );
        res.json({ ...rows[0], subcategories: [] });
    } catch (error) {
        console.error('Erro ao criar categoria:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

app.put('/api/categories/:id', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    const { name, type } = req.body || {};
    if (!name || !String(name).trim()) {
        return res.status(400).json({ error: 'Nome da categoria é obrigatório' });
    }
    
    const categoryType = type === 'GAIN' ? 'GAIN' : 'EXPENSE';

    const { rows } = await query(
        `UPDATE categories
         SET name = $3, type = $4, updated_at = now()
         WHERE id = $1 AND user_id = $2
         RETURNING
            id,
            user_id AS "userId",
            name,
            type,
            is_default AS "isDefault",
            created_at AS "createdAt",
            updated_at AS "updatedAt"`,
        [req.params.id, uid, String(name).trim(), categoryType]
    );
    if (!rows[0]) return res.sendStatus(404);
    res.json(rows[0]);
});

app.delete('/api/categories/:id', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    const { rows: existingRows } = await query(
        `SELECT id FROM categories WHERE id = $1 AND user_id = $2`,
        [req.params.id, uid]
    );
    if (!existingRows[0]) return res.status(404).json({ error: 'Categoria não encontrada' });

    await withTransaction(async (client) => {
        await client.query(`DELETE FROM subcategories WHERE category_id = $1 AND user_id = $2`, [
            req.params.id,
            uid
        ]);
        await client.query(`DELETE FROM categories WHERE id = $1 AND user_id = $2`, [req.params.id, uid]);
    });
    res.json({ ok: true });
});

app.get('/api/categories/:id/subcategories', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    const { rows } = await query(
        `SELECT
            id,
            user_id AS "userId",
            category_id AS "categoryId",
            name,
            is_default AS "isDefault",
            created_at AS "createdAt",
            updated_at AS "updatedAt"
         FROM subcategories
         WHERE category_id = $1 AND user_id = $2
         ORDER BY name ASC`,
        [req.params.id, uid]
    );
    res.json(rows);
});

app.post('/api/categories/:id/subcategories', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const categoryId = req.params.id;
        const { name } = req.body || {};
        if (!name || !String(name).trim()) {
            return res.status(400).json({ error: 'Nome da subcategoria é obrigatório' });
        }

        const n = String(name).trim();
        const { rows: catRows } = await query(
            `SELECT id FROM categories WHERE id = $1 AND user_id = $2 LIMIT 1`,
            [categoryId, uid]
        );
        if (!catRows[0]) return res.status(404).json({ error: 'Categoria não encontrada' });

        const { rows: existingRows } = await query(
            `SELECT id FROM subcategories WHERE category_id = $1 AND user_id = $2 AND name = $3 LIMIT 1`,
            [categoryId, uid, n]
        );
        if (existingRows[0]) return res.status(409).json({ error: 'Subcategoria já existe' });

        const id = crypto.randomUUID();
        const { rows } = await query(
            `INSERT INTO subcategories (id, user_id, category_id, name, is_default, created_at, updated_at)
             VALUES ($1,$2,$3,$4,false, now(), now())
             RETURNING
                id,
                user_id AS "userId",
                category_id AS "categoryId",
                name,
                is_default AS "isDefault",
                created_at AS "createdAt",
                updated_at AS "updatedAt"`,
            [id, uid, categoryId, n]
        );
        res.json(rows[0]);
    } catch (error) {
        console.error('Erro ao criar subcategoria:', error);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
});

app.put('/api/subcategories/:id', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    const { name } = req.body || {};
    if (!name || !String(name).trim()) {
        return res.status(400).json({ error: 'Nome da subcategoria é obrigatório' });
    }
    const { rows } = await query(
        `UPDATE subcategories
         SET name = $3, updated_at = now()
         WHERE id = $1 AND user_id = $2
         RETURNING
            id,
            user_id AS "userId",
            category_id AS "categoryId",
            name,
            is_default AS "isDefault",
            created_at AS "createdAt",
            updated_at AS "updatedAt"`,
        [req.params.id, uid, String(name).trim()]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Subcategoria não encontrada' });
    res.json(rows[0]);
});

app.delete('/api/subcategories/:id', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    const { rows } = await query(
        `DELETE FROM subcategories WHERE id = $1 AND user_id = $2 RETURNING id`,
        [req.params.id, uid]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Subcategoria não encontrada' });
    res.json({ ok: true });
});

// --- Delete own account ---
app.delete('/api/user', requireAuth, async (req, res) => {
    const uid = req.session.userId;
    
    await withTransaction(async (client) => {
        await client.query(`DELETE FROM debt_updates WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM debts WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM balance_snapshots WHERE user_id = $1`, [uid]);
        await client.query(
            `DELETE FROM expense_split_requests WHERE requester_user_id = $1 OR recipient_user_id = $1`,
            [uid]
        );
        await client.query(`DELETE FROM expenses WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM gains WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM cofrinho_monthly_balances WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM cofrinho_applications WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM cofrinho_bucket_goals WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM cofrinho_buckets WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM accounts WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM admin_logs WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM subcategories WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM categories WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM feedbacks WHERE user_id = $1`, [uid]);
        await client.query(`DELETE FROM kanban_cards WHERE created_by = $1`, [uid]);
        await client.query(`DELETE FROM users WHERE id = $1`, [uid]);
    });
    
    try {
        const dir = path.join(UPLOAD_DIR, 'profile_pictures');
        if (fs.existsSync(dir)) {
            fs.readdirSync(dir).forEach((fn) => {
                if (fn.startsWith(uid + '-')) fs.unlinkSync(path.join(dir, fn));
            });
        }
    } catch (e) {
        console.warn('Arquivos usuário:', e.message);
    }
    req.session.destroy(() => res.json({ ok: true }));
});

function adminDatabaseProjectLabel() {
    try {
        const u = new URL(process.env.DATABASE_URL || '');
        const host = u.hostname || '';
        if (host.includes('supabase.co')) return 'PostgreSQL (Supabase)';
        if (host) return `PostgreSQL (${host})`;
    } catch {
        /* ignore */
    }
    return 'PostgreSQL';
}

// ========== Admin API ==========
app.get('/api/admin/meta', requireAdmin, (req, res) => {
    res.json({
        projectLabel: adminDatabaseProjectLabel(),
        roles: [ROLE_USER, ROLE_ADMIN],
        appVersion: APP_VERSION,
        uploadsPath: 'platform/data/uploads (perfil e ficheiros locais)'
    });
});

app.get('/api/admin/backup/capabilities', requireAdmin, async (req, res) => {
    const pgDumpAvailable = await checkPgDumpAvailable();
    res.json({
        enabled: isDatabaseBackupEnabled(),
        pgDumpAvailable,
        recommendedFormat: 'custom',
        rateLimitMinutes: 15
    });
});

app.get('/api/admin/backup/database', requireAdmin, async (req, res) => {
    if (!isDatabaseBackupEnabled()) {
        return res.status(403).json({ error: 'Backup do banco desativado neste servidor (ADMIN_DB_BACKUP_ENABLED).' });
    }

    const rate = checkBackupRateLimit(req.session.userId);
    if (!rate.allowed) {
        const minutes = Math.ceil((rate.retryAfterMs || 0) / 60000);
        return res.status(429).json({
            error: `Aguarde cerca de ${minutes} minuto(s) antes de gerar outro backup.`,
            retryAfterMs: rate.retryAfterMs
        });
    }

    const pgDumpAvailable = await checkPgDumpAvailable();
    if (!pgDumpAvailable) {
        return res.status(503).json({
            error:
                'pg_dump não está disponível neste servidor. Instale o cliente PostgreSQL (macOS: brew install libpq; Railway: nixPkgs postgresql no nixpacks.toml).'
        });
    }

    const format = String(req.query.format || 'custom').toLowerCase() === 'sql' ? 'sql' : 'custom';
    const startedAt = Date.now();
    const child = spawnPgDump({ format });
    let stderr = '';

    child.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
    });

    child.on('error', (err) => {
        console.error('pg_dump spawn error:', err.message);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Falha ao iniciar pg_dump no servidor.' });
        } else {
            res.destroy();
        }
    });

    res.setHeader('Content-Type', backupContentType(format));
    res.setHeader('Content-Disposition', `attachment; filename="${backupFilename(format)}"`);
    res.setHeader('X-Backup-Generated-At', new Date().toISOString());
    res.setHeader('Cache-Control', 'no-store');

    child.stdout.pipe(res);

    child.on('close', async (code) => {
        const durationMs = Date.now() - startedAt;
        if (code !== 0) {
            console.error('pg_dump exit', code, stderr.slice(0, 2000));
            if (!res.headersSent) {
                res.status(500).json({ error: 'pg_dump falhou ao gerar o backup.' });
            } else if (!res.writableEnded) {
                res.destroy();
            }
            return;
        }

        recordBackupAttempt(req.session.userId);
        try {
            const id = crypto.randomUUID();
            await query(
                `INSERT INTO admin_logs (id, user_id, action, details, created_at)
                 VALUES ($1, $2, $3, $4, now())`,
                [
                    id,
                    req.session.userId,
                    'database_backup',
                    JSON.stringify({ format, durationMs })
                ]
            );
        } catch (e) {
            console.warn('admin_logs database_backup:', e.message);
        }
    });
});

app.get('/api/admin/health', requireAdmin, async (req, res) => {
    try {
        await query(`SELECT 1`);
        res.json({ ok: true, database: true, version: APP_VERSION });
    } catch (e) {
        res.status(503).json({ ok: false, database: false, error: e.message });
    }
});

app.get('/api/admin/stats', requireAdmin, async (req, res) => {
    const now = new Date();
    const d7 = new Date(now);
    d7.setDate(d7.getDate() - 7);
    const d30 = new Date(now);
    d30.setDate(d30.getDate() - 30);

    const [
        usersTotalRes,
        usersNew7dRes,
        usersNew30dRes,
        expensesCountRes,
        gainsCountRes,
        sumGainsRes,
        sumExpensesRes,
        avgBalanceRes,
        expenseCatsRes,
        activeUsersRes
    ] = await Promise.all([
        query(`SELECT COUNT(*)::int AS n FROM users`),
        query(`SELECT COUNT(*)::int AS n FROM users WHERE created_at >= $1`, [d7]),
        query(`SELECT COUNT(*)::int AS n FROM users WHERE created_at >= $1`, [d30]),
        query(`SELECT COUNT(*)::int AS n FROM expenses`),
        query(`SELECT COUNT(*)::int AS n FROM gains`),
        query(`SELECT COALESCE(SUM(amount), 0) AS s FROM gains`),
        query(`SELECT COALESCE(SUM(amount), 0) AS s FROM expenses`),
        query(`SELECT COALESCE(AVG(initial_balance), 0) AS a FROM accounts`),
        query(
            `SELECT category, COUNT(*)::int AS count
             FROM expenses
             GROUP BY category
             ORDER BY COUNT(*) DESC
             LIMIT 8`
        ),
        query(
            `SELECT COUNT(*)::int AS n
             FROM (
                 SELECT DISTINCT user_id FROM expenses WHERE date >= $1
                 UNION
                 SELECT DISTINCT user_id FROM gains WHERE date >= $1
             ) t`,
            [d30]
        )
    ]);

    const usersTotal = usersTotalRes.rows[0]?.n ?? 0;
    const usersNew7d = usersNew7dRes.rows[0]?.n ?? 0;
    const usersNew30d = usersNew30dRes.rows[0]?.n ?? 0;
    const expensesCount = expensesCountRes.rows[0]?.n ?? 0;
    const gainsCount = gainsCountRes.rows[0]?.n ?? 0;
    const gainSum = Number(sumGainsRes.rows[0]?.s) || 0;
    const expenseSum = Number(sumExpensesRes.rows[0]?.s) || 0;
    const avgBal = Number(avgBalanceRes.rows[0]?.a) || 0;
    const activeUsers30d = activeUsersRes.rows[0]?.n ?? 0;
    const retentionRatePct =
        usersTotal > 0 ? Math.round((activeUsers30d / usersTotal) * 1000) / 10 : 0;

    const [growth7, growth30] = await Promise.all([buildUserGrowthSeries(7), buildUserGrowthSeries(30)]);

    res.json({
        usersTotal,
        usersNew7d,
        usersNew30d,
        expensesCount,
        gainsCount,
        transactionsTotal: expensesCount + gainsCount,
        sumGains: gainSum,
        sumExpenses: expenseSum,
        avgAccountBalance: avgBal,
        activeUsers30d,
        retentionRatePct,
        topExpenseCategories: expenseCatsRes.rows.map((c) => ({
            category: c.category || '—',
            count: c.count
        })),
        financeDistribution: { gains: gainSum, expenses: expenseSum },
        userGrowth7: growth7,
        userGrowth30: growth30
    });
});

/** Altera o papel de um usuário (somente ADMIN autenticado). */
app.patch('/api/admin/users/:id/role', requireAdmin, async (req, res) => {
    const targetId = req.params.id;
    const { role } = req.body || {};
    const r = String(role || '').toUpperCase();
    if (r !== ROLE_USER && r !== ROLE_ADMIN) {
        return res.status(400).json({ error: 'role deve ser USER ou ADMIN' });
    }
    if (targetId === req.session.userId && r === ROLE_USER) {
        return res.status(400).json({ error: 'Você não pode remover seu próprio papel de administrador aqui' });
    }
    const { rows: targetRows } = await query(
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
            finance_preferences AS "financePreferences"
         FROM users
         WHERE id = $1`,
        [targetId]
    );
    const target = targetRows[0] || null;
    if (!target) return res.status(404).json({ error: 'Usuário não encontrado' });
    if (r === ROLE_USER && userIsAdmin(target)) {
        const { rows: adminCountRows } = await query(
            `SELECT COUNT(*)::int AS n FROM users WHERE UPPER(role) = $1`,
            [ROLE_ADMIN]
        );
        if ((adminCountRows[0]?.n ?? 0) <= 1) {
            return res.status(400).json({ error: 'Deve existir pelo menos um administrador no sistema' });
        }
    }
    const { rows: updatedRows } = await query(
        `UPDATE users SET role = $2 WHERE id = $1
         RETURNING
            id,
            email,
            name,
            password_hash AS "passwordHash",
            created_at AS "createdAt",
            currency,
            has_completed_tour AS "hasCompletedTour",
            profile_photo_url AS "profilePhotoURL",
            role,
            finance_preferences AS "financePreferences"`,
        [targetId, r]
    );
    res.json(normalizeUserDoc(userSafe(updatedRows[0])));
});

app.get('/api/admin/users', requireAdmin, async (req, res) => {
    const usersRes = await query(
        `SELECT
            u.id,
            u.email,
            u.name,
            u.password_hash AS "passwordHash",
            u.created_at AS "createdAt",
            u.currency,
            u.has_completed_tour AS "hasCompletedTour",
            u.profile_photo_url AS "profilePhotoURL",
            u.role,
            u.finance_preferences AS "financePreferences",
            COALESCE(ec.expenses_count, 0) + COALESCE(gc.gains_count, 0) AS "ledgerCount"
         FROM users u
         LEFT JOIN (
            SELECT user_id, COUNT(*)::int AS expenses_count
            FROM expenses
            GROUP BY user_id
         ) ec ON ec.user_id = u.id
         LEFT JOIN (
            SELECT user_id, COUNT(*)::int AS gains_count
            FROM gains
            GROUP BY user_id
         ) gc ON gc.user_id = u.id
         ORDER BY u.created_at DESC`
    );
    const users = usersRes.rows;
    res.json(
        users.map((u) => {
            const doc = normalizeUserDoc(userSafe(u));
            return {
                ...doc,
                ledgerCount: Number(u.ledgerCount) || 0
            };
        })
    );
});

app.get('/api/admin/ledger', requireAdmin, async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 200, 500);
    const { rows } = await query(
        `SELECT *
         FROM (
            SELECT
                'receita' AS type,
                id,
                user_id AS "userId",
                account_id AS "accountId",
                category,
                subcategory,
                amount,
                description,
                date,
                is_paid AS "isPaid"
            FROM gains
            UNION ALL
            SELECT
                'despesa' AS type,
                id,
                user_id AS "userId",
                account_id AS "accountId",
                category,
                subcategory,
                amount,
                description,
                date,
                is_paid AS "isPaid"
            FROM expenses
         ) t
         ORDER BY date DESC
         LIMIT $1`,
        [limit]
    );
    res.json(rows.map((r) => ({ ...normalizeMovement(r), type: r.type })));
});

app.get('/api/admin/logs', requireAdmin, async (req, res) => {
    const action = String(req.query.action || '').trim();
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const pageSize = Math.min(100, Math.max(5, parseInt(String(req.query.pageSize || '25'), 10) || 25));
    const from = req.query.from ? new Date(String(req.query.from)) : null;
    const to = req.query.to ? new Date(String(req.query.to)) : null;

    const conds = [];
    const params = [];
    let i = 1;
    if (action) {
        conds.push(`al.action = $${i++}`);
        params.push(action);
    }
    if (from && !Number.isNaN(from.getTime())) {
        conds.push(`al.created_at >= $${i++}`);
        params.push(from);
    }
    if (to && !Number.isNaN(to.getTime())) {
        const toEnd = new Date(to);
        toEnd.setHours(23, 59, 59, 999);
        conds.push(`al.created_at <= $${i++}`);
        params.push(toEnd);
    }
    const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

    const [totalRes, listRes] = await Promise.all([
        query(`SELECT COUNT(*)::int AS n FROM admin_logs al ${whereSql}`, params),
        query(
            `SELECT
                al.id,
                al.user_id AS "userId",
                al.action,
                al.details,
                al.created_at AS "createdAt",
                u.email AS "adminEmail",
                u.name AS "adminName"
             FROM admin_logs al
             JOIN users u ON u.id = al.user_id
             ${whereSql}
             ORDER BY al.created_at DESC
             LIMIT $${i++} OFFSET $${i++}`,
            [...params, pageSize, (page - 1) * pageSize]
        )
    ]);
    const total = totalRes.rows[0]?.n ?? 0;
    const list = listRes.rows;

    res.json({
        items: list.map((l) => ({
            ...l,
            timestamp: l.createdAt,
            adminEmail: l.adminEmail || null,
            adminName: l.adminName || null
        })),
        total,
        page,
        pageSize
    });
});

app.get('/api/admin/feedbacks', requireAdmin, async (req, res) => {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const pageSize = Math.min(100, Math.max(5, parseInt(String(req.query.pageSize || '20'), 10) || 20));

    const [totalRes, rowsRes] = await Promise.all([
        query(`SELECT COUNT(*)::int AS n FROM feedbacks`),
        query(
            `SELECT
                f.id,
                f.message,
                f.created_at AS "createdAt",
                u.email AS "userEmail",
                u.name AS "userName"
             FROM feedbacks f
             JOIN users u ON u.id = f.user_id
             ORDER BY f.created_at DESC
             LIMIT $1 OFFSET $2`,
            [pageSize, (page - 1) * pageSize]
        )
    ]);
    const total = totalRes.rows[0]?.n ?? 0;
    const rows = rowsRes.rows;

    res.json({
        items: rows.map((f) => ({
            id: f.id,
            message: f.message,
            createdAt: f.createdAt,
            user: { email: f.userEmail, name: f.userName }
        })),
        total,
        page,
        pageSize
    });
});

app.post('/api/admin/logs', requireAdmin, async (req, res) => {
    const { action, details, adminEmail, adminId, userAgent } = req.body || {};
    const id = crypto.randomUUID();
    await query(
        `INSERT INTO admin_logs (id, user_id, action, details, created_at)
         VALUES ($1,$2,$3,$4, now())`,
        [id, adminId || req.session.userId, action || 'unknown', details ? JSON.stringify(details) : null]
    );
    res.json({ id });
});

app.delete('/api/admin/users/:id', requireAdmin, async (req, res) => {
    const userId = req.params.id;
    if (userId === req.session.userId) {
        return res.status(400).json({ error: 'Não pode excluir a si mesmo' });
    }
    
    await withTransaction(async (client) => {
        await client.query(`DELETE FROM debt_updates WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM debts WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM balance_snapshots WHERE user_id = $1`, [userId]);
        await client.query(
            `DELETE FROM expense_split_requests WHERE requester_user_id = $1 OR recipient_user_id = $1`,
            [userId]
        );
        await client.query(`DELETE FROM expenses WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM gains WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM cofrinho_monthly_balances WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM cofrinho_applications WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM cofrinho_bucket_goals WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM cofrinho_buckets WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM accounts WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM admin_logs WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM subcategories WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM categories WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM feedbacks WHERE user_id = $1`, [userId]);
        await client.query(`DELETE FROM kanban_cards WHERE created_by = $1`, [userId]);
        await client.query(`DELETE FROM users WHERE id = $1`, [userId]);
    });
    
    res.json({ ok: true });
});

app.patch('/api/admin/accounts/:id/balance', requireAdmin, async (req, res) => {
    const { type, amount } = req.body || {};
    const { rows: accRows } = await query(
        `SELECT id, initial_balance AS "initialBalance" FROM accounts WHERE id = $1`,
        [req.params.id]
    );
    const acc = accRows[0] || null;
    if (!acc) return res.status(404).json({ error: 'Conta não encontrada' });
    const cur = parseFloat(acc.initialBalance);
    const base = Number.isFinite(cur) ? cur : 0;
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) return res.status(400).json({ error: 'Valor inválido' });
    
    const next = type === 'receita' ? base + amt : base - amt;
    const { rows: updatedRows } = await query(
        `UPDATE accounts
         SET initial_balance = $2
         WHERE id = $1
         RETURNING
            id,
            user_id AS "userId",
            name,
            type,
            initial_balance AS "initialBalance",
            holder_name AS "holderName",
            plastic_tone AS "plasticTone",
            plastic_color AS "plasticColor",
            "limit",
            close_day AS "closeDay",
            due_day AS "dueDay",
            linked_account_id AS "linkedAccountId"`,
        [req.params.id, next]
    );
    res.json(updatedRows[0]);
});

app.post('/api/admin/users/:id/reset-password', requireAdmin, async (req, res) => {
    const { rows: userRows } = await query(`SELECT id FROM users WHERE id = $1`, [req.params.id]);
    const u = userRows[0] || null;
    if (!u) return res.status(404).json({ error: 'Usuário não encontrado' });
    const temp = crypto.randomBytes(6).toString('base64url');
    const passwordHash = bcrypt.hashSync(temp, 10);
    await query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [req.params.id, passwordHash]);
    res.json({ temporaryPassword: temp });
});

app.get('/api/admin/user/:id/details', requireAdmin, async (req, res) => {
    const userId = req.params.id;
    const [
        accRes,
        bucketsRes,
        appsCountRes,
        expCountRes,
        gainCountRes,
        lastExpRes,
        lastGainRes
    ] = await Promise.all([
        query(
            `SELECT
                id,
                user_id AS "userId",
                name,
                type,
                initial_balance AS "initialBalance",
                holder_name AS "holderName",
                plastic_tone AS "plasticTone",
                plastic_color AS "plasticColor",
                "limit",
                close_day AS "closeDay",
                due_day AS "dueDay",
                linked_account_id AS "linkedAccountId"
             FROM accounts
             WHERE user_id = $1`,
            [userId]
        ),
        query(
            `SELECT id, user_id AS "userId", name, color_key AS "colorKey", icon
             FROM cofrinho_buckets
             WHERE user_id = $1
             ORDER BY sort_order ASC, name ASC`,
            [userId]
        ),
        query(`SELECT COUNT(*)::int AS n FROM cofrinho_applications WHERE user_id = $1`, [userId]),
        query(`SELECT COUNT(*)::int AS n FROM expenses WHERE user_id = $1`, [userId]),
        query(`SELECT COUNT(*)::int AS n FROM gains WHERE user_id = $1`, [userId]),
        query(`SELECT date FROM expenses WHERE user_id = $1 ORDER BY date DESC LIMIT 1`, [userId]),
        query(`SELECT date FROM gains WHERE user_id = $1 ORDER BY date DESC LIMIT 1`, [userId])
    ]);
    const accounts = accRes.rows;
    const cofrinhoBuckets = bucketsRes.rows;
    const cofrinhoApplicationCount = appsCountRes.rows[0]?.n ?? 0;
    const expenseCount = expCountRes.rows[0]?.n ?? 0;
    const gainCount = gainCountRes.rows[0]?.n ?? 0;
    const lastExpense = lastExpRes.rows[0] || null;
    const lastGain = lastGainRes.rows[0] || null;

    let lastActivity = null;
    const le = lastExpense?.date ? new Date(lastExpense.date).getTime() : 0;
    const lg = lastGain?.date ? new Date(lastGain.date).getTime() : 0;
    if (le || lg) {
        lastActivity = new Date(Math.max(le, lg)).toISOString();
    }

    res.json({
        accounts,
        cofrinhoBuckets,
        cofrinhoApplicationCount,
        summary: {
            expenseCount,
            gainCount,
            lastActivity
        }
    });
});

// --- Kanban Cards (compartilhado entre todos usuários) ---
app.get('/api/kanban-cards', requireAuth, async (req, res) => {
    try {
        const { rows } = await query(
            `SELECT
                kc.id,
                kc.title,
                kc.type,
                kc.column,
                kc.description,
                kc.image,
                kc.screen,
                kc.steps,
                kc.expected,
                kc.actual,
                kc.benefit,
                kc.created_by AS "createdBy",
                kc.created_at AS "createdAt",
                kc.updated_at AS "updatedAt",
                json_build_object('id', u.id, 'name', u.name, 'email', u.email) AS creator
             FROM kanban_cards kc
             JOIN users u ON u.id = kc.created_by
             ORDER BY kc.created_at DESC`
        );
        res.json(rows);
    } catch (error) {
        console.error('Erro ao buscar kanban cards:', error);
        res.status(500).json({ error: 'Erro ao buscar cards' });
    }
});

app.post('/api/kanban-cards', requireAuth, async (req, res) => {
    try {
        const uid = req.session.userId;
        const {
            title, description, column: columnValue, image,
            type, screen, steps, expected, actual, benefit
        } = req.body || {};

        if (!title || !title.trim()) {
            return res.status(400).json({ error: 'Título é obrigatório' });
        }

        // Validar tipo
        const validTypes = ['bug', 'melhoria', 'melhoria_rapida'];
        const cardType = validTypes.includes(type) ? type : 'melhoria';

        // Validar tamanho da imagem (max ~1.5MB em Base64)
        if (image && image.length > 2 * 1024 * 1024) {
            return res.status(400).json({ error: 'Imagem muito grande. Máximo 1.5MB.' });
        }

        const validColumns = ['backlog', 'ativo', 'teste', 'finalizado'];
        const column = validColumns.includes(columnValue) ? columnValue : 'backlog';

        const id = crypto.randomUUID();
        const { rows } = await query(
            `INSERT INTO kanban_cards (
                id, title, type, "column",
                description, image,
                screen, steps, expected, actual, benefit,
                created_by, created_at, updated_at
             ) VALUES (
                $1,$2,$3,$4,
                $5,$6,
                $7,$8,$9,$10,$11,
                $12, now(), now()
             )
             RETURNING
                id, title, type, "column", description, image,
                screen, steps, expected, actual, benefit,
                created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"`,
            [
                id,
                title.trim(),
                cardType,
                column,
                description?.trim() || null,
                image || null,
                cardType === 'bug' ? screen?.trim() || null : null,
                cardType === 'bug' ? steps?.trim() || null : null,
                cardType === 'bug' ? expected?.trim() || null : null,
                cardType === 'bug' ? actual?.trim() || null : null,
                cardType === 'melhoria' ? benefit?.trim() || null : null,
                uid
            ]
        );
        const card = rows[0];
        const { rows: creatorRows } = await query(
            `SELECT json_build_object('id', id, 'name', name, 'email', email) AS creator FROM users WHERE id = $1`,
            [uid]
        );
        res.json({ ...card, creator: creatorRows[0]?.creator });
    } catch (error) {
        console.error('Erro ao criar kanban card:', error);
        console.error('Detalhes:', error.message);
        if (error.meta) console.error('Meta:', error.meta);
        res.status(500).json({ error: 'Erro ao criar card', details: error.message });
    }
});

app.put('/api/kanban-cards/:id', requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const {
            title, description, column: columnValue, image,
            type, screen, steps, expected, actual, benefit
        } = req.body || {};
        const { rows: existingRows } = await query(
            `SELECT created_by AS "createdBy" FROM kanban_cards WHERE id = $1`,
            [id]
        );
        const existing = existingRows[0] || null;
        if (!existing) return res.status(404).json({ error: 'Card não encontrado' });

        // Validar tamanho da imagem (max ~1.5MB em Base64 ~ 2MB original)
        if (image && image.length > 2 * 1024 * 1024) {
            return res.status(400).json({ error: 'Imagem muito grande. Máximo 1.5MB.' });
        }

        const validColumns = ['backlog', 'ativo', 'teste', 'finalizado'];
        const validTypes = ['bug', 'melhoria', 'melhoria_rapida'];

        const sets = [];
        const params = [];
        let i = 1;
        function addSet(col, val) {
            sets.push(`${col} = $${i++}`);
            params.push(val);
        }
        if (title !== undefined) addSet('title', title.trim());
        if (type !== undefined && validTypes.includes(type)) addSet('type', type);
        if (description !== undefined) addSet('description', description?.trim() || null);
        if (columnValue !== undefined && validColumns.includes(columnValue)) addSet('"column"', columnValue);
        if (image !== undefined) addSet('image', image || null);
        if (screen !== undefined) addSet('screen', screen?.trim() || null);
        if (steps !== undefined) addSet('steps', steps?.trim() || null);
        if (expected !== undefined) addSet('expected', expected?.trim() || null);
        if (actual !== undefined) addSet('actual', actual?.trim() || null);
        if (benefit !== undefined) addSet('benefit', benefit?.trim() || null);
        addSet('updated_at', new Date());

        params.push(id);
        const { rows } = await query(
            `UPDATE kanban_cards
             SET ${sets.join(', ')}
             WHERE id = $${i++}
             RETURNING
                id, title, type, "column", description, image,
                screen, steps, expected, actual, benefit,
                created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"`,
            params
        );
        const card = rows[0];
        const { rows: creatorRows } = await query(
            `SELECT json_build_object('id', id, 'name', name, 'email', email) AS creator FROM users WHERE id = $1`,
            [card.createdBy]
        );
        res.json({ ...card, creator: creatorRows[0]?.creator });
    } catch (error) {
        console.error('Erro ao atualizar kanban card:', error);
        console.error('Detalhes:', error.message, error.stack);
        res.status(500).json({ error: 'Erro ao atualizar card', details: error.message });
    }
});

app.delete('/api/kanban-cards/:id', requireAuth, async (req, res) => {
    try {
        const { id } = req.params;
        const { rows } = await query(`DELETE FROM kanban_cards WHERE id = $1 RETURNING id`, [id]);
        if (!rows[0]) return res.status(404).json({ error: 'Card não encontrado' });
        res.json({ ok: true });
    } catch (error) {
        console.error('Erro ao deletar kanban card:', error);
        res.status(500).json({ error: 'Erro ao deletar card' });
    }
});

registerAgentTokenRoutes(app);
registerFinanceAgentRoutes(app, { normalizeMovement });
registerOpenFinanceRoutes(app);
registerDomainRoutes(app, { requireAuth });

/** Produção (Railway etc.): API + React (`front/dist`) ou legado (`dist`) + `/admin`. */
function mountProductionFrontend() {
    const cssPath = path.join(ROOT, 'legacy-web', 'css');
    const jsPath = path.join(ROOT, 'legacy-web', 'js');
    const adminPath = path.join(ROOT, 'platform', 'admin');
    const legacyDist = path.join(ROOT, 'dist');
    const reactDist = path.join(ROOT, 'front', 'dist');
    const preferReact =
        process.env.MEU_MUNDO_FRONT === 'react' ||
        (process.env.MEU_MUNDO_FRONT !== 'legacy' && fs.existsSync(reactDist));
    const distPath = preferReact && fs.existsSync(reactDist) ? reactDist : legacyDist;
    const servingReact = distPath === reactDist;

    if (!servingReact) {
        if (fs.existsSync(cssPath)) {
            app.use('/css', express.static(cssPath));
        }
        if (fs.existsSync(jsPath)) {
            app.use('/js', express.static(jsPath));
        }
    }

    if (fs.existsSync(adminPath)) {
        app.get('/admin', (_req, res) => res.redirect(302, '/admin/'));
        app.use('/admin', express.static(adminPath, { index: 'index.html' }));
        app.get('/admin/*', (req, res, next) => {
            if (req.path.startsWith('/api')) return next();
            const rel = req.path.replace(/^\/admin\/?/, '') || 'index.html';
            const adminRoot = path.resolve(adminPath);
            const filePath = path.resolve(adminRoot, rel);
            if (!filePath.startsWith(adminRoot + path.sep) && filePath !== adminRoot) {
                return res.status(400).end();
            }
            if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
                return res.sendFile(filePath, (err) => (err ? next(err) : undefined));
            }
            return res.sendFile(path.join(adminPath, 'index.html'), (err) =>
                err ? next(err) : undefined
            );
        });
    }

    const viteDevUrl = process.env.MEU_MUNDO_VITE_URL?.trim().replace(/\/$/, '');
    if (viteDevUrl) {
        console.log(`[front] Dev: HTML → ${viteDevUrl} (código ao vivo no Vite, não em front/dist)`);
        app.get(/.*/, (req, res, next) => {
            if (req.path.startsWith('/api') || req.path.startsWith('/admin') || req.path.startsWith('/uploads')) {
                return next();
            }
            if (req.method !== 'GET' && req.method !== 'HEAD') return next();
            const ext = path.extname(req.path);
            if (ext && ext !== '.html') return next();
            const accept = req.headers.accept || '';
            const wantsHtml =
                accept.includes('text/html') || req.path === '/' || req.path.endsWith('.html') || !ext;
            if (!wantsHtml) return next();
            const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
            return res.redirect(302, `${viteDevUrl}${req.path}${qs}`);
        });
        return;
    }

    if (fs.existsSync(distPath)) {
        console.log(`[front] Servindo ${servingReact ? 'React' : 'legado'} em ${distPath}`);
        if (process.env.NODE_ENV !== 'production' && servingReact) {
            console.warn(
                `[front] Dev sem Vite: você vê front/dist até rodar npm run build:front. ` +
                    `Prefira npm run dev e abra http://localhost:5174`
            );
        }
        app.use(
            express.static(distPath, {
                setHeaders(res, filePath) {
                    if (filePath.endsWith(`${path.sep}index.html`) || filePath.endsWith('/index.html')) {
                        res.setHeader('Cache-Control', 'no-cache');
                    }
                }
            })
        );
        app.get(/.*/, (req, res, next) => {
            if (req.path.startsWith('/api') || req.path.startsWith('/admin')) return next();
            res.sendFile(path.join(distPath, 'index.html'), (err) => (err ? next(err) : undefined));
        });
    } else {
        console.warn(
            `[front] Sem dist (${reactDist} / ${legacyDist}); GET / retorna 404. Rode npm run build:front no deploy.`
        );
    }
}

async function startServer() {
    try {
        await ensureAccountWalletColumns();
    } catch (e) {
        console.error('[migration] account wallet columns (startup):', e?.message || e);
        process.exit(1);
    }
    try {
        await ensureExpenseTripLinkColumns();
    } catch (e) {
        console.error('[migration] expense trip link (startup):', e?.message || e);
    }
    mountProductionFrontend();

    const server = app.listen(PORT, HOST, () => {
        console.log(`API ${AppBrand.NAME} em http://localhost:${PORT}`);
        logLanUrls(PORT);
    });
    server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
            console.error(
                `\n[ERRO] A porta ${PORT} já está em uso.\n` +
                    '  Feche o outro terminal com "npm run server" ou mate o processo:\n' +
                    '  netstat -ano | findstr :' +
                    PORT +
                    '\n' +
                    '  taskkill /PID <PID> /F\n' +
                    '  Ou use outra porta: PowerShell: $env:PORT=3002; npm run dev\n'
            );
            process.exit(1);
        }
        throw err;
    });
}

void startServer();
