import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import express from 'express';
import session from 'express-session';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MILLENA = '11111111-1111-1111-1111-111111111111';
const ALEX = '22222222-2222-2222-2222-222222222222';
const OUTSIDER = '33333333-3333-3333-3333-333333333333';
const SECRET_TRIP = '72222222-2222-2222-2222-222222222222';
const LISBON_TRIP = '71111111-1111-1111-1111-111111111111';

const FINANCIAL_TABLES = [
    'users',
    'households',
    'household_members',
    'accounts',
    'expenses',
    'gains',
    'debts',
    'debt_updates',
    'expense_split_requests',
    'user_notifications',
    'categories',
    'subcategories',
    'cofrinho_buckets',
    'cofrinho_applications',
    'cofrinho_bucket_goals',
    'cofrinho_monthly_balances',
    'trips',
    'balance_snapshots'
];

let pg;
let query;
let buildFinanceDataPayloadReadOnly;
let withReadOnlyTransaction;
let registerFinanceReadOnlyRoutes;
let requireAuth;

async function fingerprint(client) {
    const parts = [];
    for (const table of FINANCIAL_TABLES) {
        const { rows } = await client.query(
            `SELECT md5(COALESCE(string_agg(t::text, '|' ORDER BY t::text), '')) AS hash, COUNT(*)::int AS n FROM ${table} t`
        );
        parts.push(`${table}:${rows[0].n}:${rows[0].hash}`);
    }
    return parts.join(';');
}

async function startTestServer() {
    const app = express();
    app.use(
        session({
            secret: 'finance-read-only-test',
            resave: false,
            saveUninitialized: false
        })
    );
    app.use((req, _res, next) => {
        const uid = req.header('x-test-user');
        if (uid) req.session.userId = uid;
        next();
    });
    registerFinanceReadOnlyRoutes(app, { requireAuth });
    return new Promise((resolve) => {
        const server = app.listen(0, '127.0.0.1', () => resolve(server));
    });
}

async function getJson(server, pathName, userId) {
    const { port } = server.address();
    const headers = userId ? { 'x-test-user': userId } : {};
    const response = await fetch(`http://127.0.0.1:${port}${pathName}`, { headers });
    const body = await response.json();
    return { status: response.status, body };
}

async function loadEmbeddedPostgres() {
    try {
        const mod = await import('embedded-postgres');
        return mod.default ?? mod;
    } catch {
        const mod = await import(
            '/tmp/mm-finance-readonly-pg/node_modules/embedded-postgres/dist/index.js'
        );
        return mod.default ?? mod;
    }
}

test.before(async () => {
    const EmbeddedPostgres = await loadEmbeddedPostgres();
    const dataDir = fs.mkdtempSync(path.join('/tmp', 'mm-finance-ro-'));
    pg = new EmbeddedPostgres({
        databaseDir: dataDir,
        user: 'postgres',
        password: 'postgres',
        port: 55432,
        persistent: false,
        autoRehydrateSymlinks: true
    });
    await pg.initialise();
    await pg.start();
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:55432/postgres';

    const db = await import('../../../back/db.js');
    query = db.query;
    ({ withReadOnlyTransaction } = db);
    ({ buildFinanceDataPayloadReadOnly } = await import('../../../back/finance-data-bundle.js'));
    ({ registerFinanceReadOnlyRoutes } = await import('../../../back/routes/finance-read-only.routes.js'));
    ({ requireAuth } = await import('../../../back/middleware/auth.js'));

    const schema = fs.readFileSync(path.join(__dirname, 'finance-read-only.schema.sql'), 'utf8');
    const seed = fs.readFileSync(path.join(__dirname, 'finance-read-only.seed.sql'), 'utf8');
    await query(schema);
    await query(seed);
});

test.after(async () => {
    try {
        const db = await import('../../../back/db.js');
        await db.pool.end();
    } catch {
        // O pool pode não ter sido aberto se o setup falhou.
    }
    if (pg) await pg.stop();
});

test('rota exige autenticação', async () => {
    const server = await startTestServer();
    try {
        const core = await getJson(server, '/api/data/core/read-only');
        const trips = await getJson(server, '/api/trips/read-only');
        const presentation = await getJson(
            server,
            '/api/finance/presentation/read-only?period=month-12&civilYear=2026'
        );
        assert.equal(core.status, 401);
        assert.equal(trips.status, 401);
        const cofrinhos = await getJson(server, '/api/finance/cofrinhos/read-only');
        const wallet = await getJson(server, '/api/finance/wallet/read-only?period=month-12&civilYear=2026');
        const invoices = await getJson(server, '/api/finance/invoices/read-only?period=month-12&civilYear=2026');
        const notifications = await getJson(server, '/api/finance/notifications/read-only');
        assert.equal(presentation.status, 401);
        assert.equal(cofrinhos.status, 401);
        assert.equal(wallet.status, 401);
        assert.equal(invoices.status, 401);
        assert.equal(notifications.status, 401);
    } finally {
        server.close();
    }
});

test('bundle read-only devolve contrato compatível e isola household', async () => {
    const payload = await buildFinanceDataPayloadReadOnly(MILLENA);
    assert.equal(payload.userProfile.name, 'Millena Sintetica');
    assert.equal(payload.userAccounts.length, 3);
    assert.ok(payload.userAccounts.some((a) => a.holderUserId === ALEX));
    assert.ok(!payload.userAccounts.some((a) => a.name === 'Conta Outsider'));
    assert.ok(payload.userExpenses.some((e) => e.description === 'Feira'));
    assert.ok(payload.userExpenses.some((e) => e.description === 'Cafe Alex'));
    assert.ok(payload.userExpenses.some((e) => e.description === 'Notebook' && e.installmentCount === 6));
    assert.ok(payload.userExpenses.some((e) => e.category === 'Cofrinhos' && e.subcategory === 'Pool' && Number(e.amount) === 200));
    assert.ok(!payload.userExpenses.some((e) => e.description === 'Segredo outsider'));
    assert.equal(payload.userGains[0].amount, 6200);
    assert.equal(payload.expenseSplitRequests.incoming.length, 1);
    assert.equal(Number(payload.expenseSplitRequests.incoming[0].amount), 60.25);
    assert.equal(payload.cofrinhoBuckets.length, 2);
    assert.ok(payload.cofrinhoBuckets.some((b) => b.name === 'Fundo Emergencia'));
    assert.equal(payload.cofrinhoApplications.length, 1);
    assert.equal(Number(payload.cofrinhoMonthlyBalances[0].balanceWithYield), 203);
    assert.equal(Number(payload.cofrinhoMonthlyBalances[0].principalAmount), 200);
    assert.match(String(payload.cofrinhoMonthlyBalances[0].referenceMonth), /^\d{4}-\d{2}-\d{2}/);
    assert.equal(payload.cofrinhoBucketGoals[0].targetAmount, 5000);
    assert.ok(payload.cofrinhoTripPayloadOutflows.some((row) => row.tripExpenseId === 'te-1' && Number(row.amount) === 90));
    assert.equal(payload.readOnlyMeta.readOnly, true);
    assert.ok(Array.isArray(payload.userNotifications));

    const outsider = await buildFinanceDataPayloadReadOnly(OUTSIDER);
    assert.equal(outsider.userProfile.name, 'Outsider Sintetico');
    assert.ok(outsider.userAccounts.some((a) => a.name === 'Conta Outsider'));
    assert.ok(!outsider.userAccounts.some((a) => a.name === 'Conta Millena'));
    assert.ok(!outsider.userExpenses.some((e) => e.description === 'Feira'));
    assert.equal(outsider.cofrinhoBuckets.length, 0);
});

test('viagens read-only respeitam household e participantes', async () => {
    const server = await startTestServer();
    try {
        const millena = await getJson(server, '/api/trips/read-only', MILLENA);
        const outsider = await getJson(server, '/api/trips/read-only', OUTSIDER);
        assert.equal(millena.status, 200);
        assert.deepEqual(
            millena.body.trips.map((t) => t.id).sort(),
            [LISBON_TRIP]
        );
        assert.equal(outsider.body.trips.some((t) => t.id === LISBON_TRIP), false);
        assert.equal(outsider.body.trips.some((t) => t.id === SECRET_TRIP), true);

        const forbidden = await getJson(server, `/api/trips/${SECRET_TRIP}/read-only`, MILLENA);
        assert.equal(forbidden.status, 404);

        const allowed = await getJson(server, `/api/trips/${LISBON_TRIP}/read-only`, ALEX);
        assert.equal(allowed.status, 200);
        assert.equal(allowed.body.trip.title, 'Lisboa');

        const millenaMoves = await getJson(server, `/api/trips/${LISBON_TRIP}/finance-movements/read-only`, MILLENA);
        assert.equal(millenaMoves.status, 200);
        assert.ok(Array.isArray(millenaMoves.body.movements));

        const forbiddenMoves = await getJson(server, `/api/trips/${LISBON_TRIP}/finance-movements/read-only`, OUTSIDER);
        assert.equal(forbiddenMoves.status, 404);

        const core = await getJson(server, '/api/data/core/read-only', MILLENA);
        assert.equal(core.status, 200);
        assert.equal(core.body.readOnlyMeta.readOnly, true);
        assert.ok(Array.isArray(core.body.userAccounts));
        assert.ok(Array.isArray(core.body.userExpenses));
        assert.ok(Array.isArray(core.body.cofrinhoBuckets));
        assert.ok(core.body.userExpenses.some((e) => e.description === 'Notebook'));
    } finally {
        server.close();
    }
});

test('presentation read-only responde e valida query', async () => {
    const server = await startTestServer();
    try {
        const ok = await getJson(
            server,
            '/api/finance/presentation/read-only?period=month-12&civilYear=2026',
            MILLENA
        );
        assert.equal(ok.status, 200);
        assert.equal(ok.body.presentation.meta.version, 2);
        assert.equal(ok.body.presentation.meta.period, 'month-12');
        assert.equal(ok.body.presentation.meta.civilMonth, 12);
        assert.equal(ok.body.presentation.meta.monthIndex, 11);
        assert.equal(ok.body.readOnlyMeta.readOnly, true);
        assert.ok(parseFloat(ok.body.presentation.income.total.amount) >= 6200);
        assert.ok(Array.isArray(ok.body.presentation.income.ledger.display));
        assert.ok(Array.isArray(ok.body.presentation.income.ledger.statsBasis));
        assert.ok(Array.isArray(ok.body.presentation.income.categories.slices));
        assert.ok(ok.body.presentation.outflows.buckets.fixed.paid);
        assert.equal(ok.body.presentation.outflows.buckets.fixed.partial.dataAvailable, false);
        assert.ok(
            ok.body.presentation.outflows.buckets.cofrinhos.count >= 0 &&
                parseFloat(ok.body.presentation.outflows.summaryTotal.amount) >=
                    parseFloat(ok.body.presentation.outflows.ledgerMainTotal.amount)
        );

        const badPeriod = await getJson(
            server,
            '/api/finance/presentation/read-only?period=year&civilYear=2026',
            MILLENA
        );
        assert.equal(badPeriod.status, 400);
        const monthZero = await getJson(
            server,
            '/api/finance/presentation/read-only?period=month-0&civilYear=2026',
            MILLENA
        );
        assert.equal(monthZero.status, 400);
        const nov = await getJson(
            server,
            '/api/finance/presentation/read-only?period=month-11&civilYear=2026',
            MILLENA
        );
        assert.equal(nov.status, 200);
        assert.equal(nov.body.presentation.meta.civilMonth, 11);
        assert.equal(nov.body.presentation.meta.monthIndex, 10);
    } finally {
        server.close();
    }
});

test('calendar read-only: contrato v1, query e semânticas', async () => {
    const server = await startTestServer();
    try {
        const ok = await getJson(
            server,
            '/api/finance/calendar/read-only?period=month-12&civilYear=2026&throughDay=20&detailDay=1',
            MILLENA
        );
        assert.equal(ok.status, 200);
        assert.equal(ok.body.presentation.meta.version, 1);
        assert.equal(ok.body.presentation.meta.semantics, 'cashFlow');
        assert.equal(ok.body.presentation.ledger, undefined);

        const ledger = await getJson(
            server,
            '/api/finance/calendar/read-only?period=month-12&civilYear=2026&throughDay=20&includeLedger=1&ledgerScope=month',
            MILLENA
        );
        assert.equal(ledger.status, 200);
        assert.equal(ledger.body.presentation.meta.version, 2);
        assert.equal(ledger.body.presentation.meta.ledger?.included, true);
        assert.ok(Array.isArray(ledger.body.presentation.ledger.lines));
        assert.ok(Array.isArray(ledger.body.presentation.ledger.dayBalances));
        assert.equal(ok.body.presentation.meta.timeZone, 'America/Recife');
        assert.ok(Array.isArray(ok.body.presentation.month.days));
        assert.ok(ok.body.presentation.dayDetail);
        assert.equal(ok.body.readOnlyMeta.readOnly, true);

        const saldo = await getJson(
            server,
            '/api/finance/calendar/read-only?period=month-12&civilYear=2026&semantics=cashSaldo',
            MILLENA
        );
        assert.equal(saldo.status, 200);
        assert.equal(saldo.body.presentation.meta.semantics, 'cashSaldo');
        const anyBalance = saldo.body.presentation.month.days.some((d) => d.balanceEnd != null);
        assert.ok(anyBalance);

        const badDay = await getJson(
            server,
            '/api/finance/calendar/read-only?period=month-2&civilYear=2026&detailDay=31',
            MILLENA
        );
        assert.equal(badDay.status, 400);
    } finally {
        server.close();
    }
});

test('wallet read-only: contrato v1, query e paridade presentation slices', async () => {
    const server = await startTestServer();
    try {
        const unauth = await getJson(server, '/api/finance/wallet/read-only?period=month-12&civilYear=2026');
        assert.equal(unauth.status, 401);

        const ok = await getJson(
            server,
            '/api/finance/wallet/read-only?period=month-12&civilYear=2026&throughDay=20',
            MILLENA
        );
        assert.equal(ok.status, 200);
        assert.equal(ok.body.presentation.meta.version, 1);
        assert.equal(ok.body.presentation.meta.civilMonth, 12);
        assert.equal(ok.body.presentation.meta.throughDay, 20);
        assert.equal(ok.body.presentation.meta.timeZone, 'America/Recife');
        assert.ok(Array.isArray(ok.body.presentation.groups));
        assert.ok(ok.body.presentation.summaryStats);
        assert.ok(ok.body.presentation.accountBalance?.total?.amount);
        assert.ok(ok.body.presentation.availableCash?.total?.amount);
        assert.equal(ok.body.readOnlyMeta.readOnly, true);

        const pres = await getJson(
            server,
            '/api/finance/presentation/read-only?period=month-12&civilYear=2026&throughDay=20',
            MILLENA
        );
        assert.equal(pres.status, 200);
        assert.equal(
            ok.body.presentation.accountBalance.total.amount,
            pres.body.presentation.accountBalance.total.amount
        );
        assert.equal(
            ok.body.presentation.availableCash.total.amount,
            pres.body.presentation.availableCash.total.amount
        );

        const bad = await getJson(
            server,
            '/api/finance/wallet/read-only?period=month-13&civilYear=2026',
            MILLENA
        );
        assert.equal(bad.status, 400);

        for (const spec of [
            { period: 'month-11', civilYear: 2026, throughDay: 30 },
            { period: 'month-12', civilYear: 2026, throughDay: 20 },
            { period: 'month-1', civilYear: 2027, throughDay: 31 }
        ]) {
            const walletMonth = await getJson(
                server,
                `/api/finance/wallet/read-only?period=${spec.period}&civilYear=${spec.civilYear}&throughDay=${spec.throughDay}`,
                MILLENA
            );
            const presMonth = await getJson(
                server,
                `/api/finance/presentation/read-only?period=${spec.period}&civilYear=${spec.civilYear}&throughDay=${spec.throughDay}`,
                MILLENA
            );
            assert.equal(walletMonth.status, 200);
            assert.equal(presMonth.status, 200);
            assert.equal(
                walletMonth.body.presentation.accountBalance.total.amount,
                presMonth.body.presentation.accountBalance.total.amount
            );
            assert.equal(
                walletMonth.body.presentation.availableCash.total.amount,
                presMonth.body.presentation.availableCash.total.amount
            );
        }

        const millenaGroups = ok.body.presentation.groups.map((g) => g.title);
        assert.ok(millenaGroups.includes('Conta Millena'));
        assert.equal(millenaGroups.includes('Conta Outsider'), false);
        assert.ok(ok.body.presentation.groups.some((g) => g.linkedCreditCardIds?.includes('c1111111-1111-1111-1111-111111111111')));

        const alex = await getJson(
            server,
            '/api/finance/wallet/read-only?period=month-12&civilYear=2026&throughDay=20',
            ALEX
        );
        assert.equal(alex.status, 200);
        const alexGroups = alex.body.presentation.groups.map((g) => g.title);
        assert.equal(alexGroups.includes('Conta Outsider'), false);
        assert.ok(alexGroups.includes('Conta Alex') || alexGroups.includes('Conta Millena'));

        const outsider = await getJson(
            server,
            '/api/finance/wallet/read-only?period=month-12&civilYear=2026&throughDay=20',
            OUTSIDER
        );
        assert.equal(outsider.status, 200);
        const outsiderGroups = outsider.body.presentation.groups.map((g) => g.title);
        assert.ok(outsiderGroups.includes('Conta Outsider'));
        assert.equal(outsiderGroups.includes('Conta Millena'), false);
        assert.equal(outsiderGroups.includes('Conta Alex'), false);
        assert.equal(outsiderGroups.includes('Cartao Millena'), false);
        assert.notEqual(
            outsider.body.presentation.availableCash.total.amount,
            ok.body.presentation.availableCash.total.amount
        );
    } finally {
        server.close();
    }
});

test('invoices read-only: contrato v2 e paridade presentation bundles', async () => {
    const server = await startTestServer();
    try {
        const unauth = await getJson(server, '/api/finance/invoices/read-only?period=month-12&civilYear=2026');
        assert.equal(unauth.status, 401);

        const ok = await getJson(
            server,
            '/api/finance/invoices/read-only?period=month-12&civilYear=2026&throughDay=20',
            MILLENA
        );
        assert.equal(ok.status, 200);
        assert.equal(ok.body.presentation.meta.version, 2);
        assert.equal(ok.body.presentation.meta.civilMonth, 12);
        assert.equal(ok.body.presentation.meta.timeZone, 'America/Recife');
        assert.ok(ok.body.presentation.meta.semantics);
        assert.ok(Array.isArray(ok.body.presentation.bundles));
        assert.ok(Array.isArray(ok.body.presentation.purchases));
        assert.ok(ok.body.presentation.summaryStats);
        assert.ok(ok.body.presentation.bucket.onInvoice);
        assert.ok(ok.body.presentation.bucket.onListPayment);
        assert.ok(ok.body.presentation.bucket.amountFromRoundedLines);
        assert.equal(ok.body.readOnlyMeta.readOnly, true);

        const pres = await getJson(
            server,
            '/api/finance/presentation/read-only?period=month-12&civilYear=2026&throughDay=20',
            MILLENA
        );
        assert.equal(pres.status, 200);
        assert.equal(
            ok.body.presentation.bucket.amount,
            pres.body.presentation.outflows.buckets.invoices.amount
        );
        if (ok.body.presentation.bundles.length > 0 && pres.body.presentation.outflows.buckets.invoices.bundles.length > 0) {
            assert.equal(
                ok.body.presentation.bundles[0].grossAmount,
                pres.body.presentation.outflows.buckets.invoices.bundles[0].grossAmount
            );
        }

        const wallet = await getJson(
            server,
            '/api/finance/wallet/read-only?period=month-12&civilYear=2026&throughDay=20',
            MILLENA
        );
        assert.equal(
            ok.body.presentation.summaryStats.monthInvoices,
            wallet.body.presentation.summaryStats.monthInvoices
        );

        const bad = await getJson(
            server,
            '/api/finance/invoices/read-only?period=month-99&civilYear=2026',
            MILLENA
        );
        assert.equal(bad.status, 400);
    } finally {
        server.close();
    }
});

test('flux read-only: contrato v1 year/month e includeBalanceSeries', async () => {
    const server = await startTestServer();
    try {
        const unauth = await getJson(server, '/api/finance/flux/read-only?scope=year&civilYear=2026');
        assert.equal(unauth.status, 401);

        const year = await getJson(server, '/api/finance/flux/read-only?scope=year&civilYear=2026', MILLENA);
        assert.equal(year.status, 200);
        assert.equal(year.body.presentation.meta.version, 1);
        assert.equal(year.body.presentation.meta.scope, 'year');
        assert.equal(year.body.presentation.meta.semantics, 'fluxChart');
        assert.equal(year.body.presentation.meta.includeBalanceSeries, false);
        assert.equal(year.body.presentation.series.labels.length, 12);
        assert.equal(year.body.presentation.series.balanceEnd, undefined);
        assert.ok(year.body.presentation.series.gains.every((c) => c.dataAvailable === true));
        assert.equal(year.body.readOnlyMeta.readOnly, true);

        const month = await getJson(
            server,
            '/api/finance/flux/read-only?scope=month&period=month-12&civilYear=2026&throughDay=20',
            MILLENA
        );
        assert.equal(month.status, 200);
        assert.equal(month.body.presentation.meta.scope, 'month');
        assert.equal(month.body.presentation.meta.throughDay, 20);
        assert.equal(month.body.presentation.series.labels.length, 20);

        const withBal = await getJson(
            server,
            '/api/finance/flux/read-only?scope=year&civilYear=2026&includeBalanceSeries=1',
            MILLENA
        );
        assert.equal(withBal.status, 200);
        assert.equal(withBal.body.presentation.meta.includeBalanceSeries, true);
        assert.equal(withBal.body.presentation.series.balanceEnd.length, 12);

        const badScope = await getJson(
            server,
            '/api/finance/flux/read-only?scope=month&civilYear=2026',
            MILLENA
        );
        assert.equal(badScope.status, 400);

        const fullMonth = await getJson(
            server,
            '/api/finance/flux/read-only?scope=month&period=month-12&civilYear=2026',
            MILLENA
        );
        assert.equal(fullMonth.status, 200);
        assert.equal(fullMonth.body.presentation.meta.throughDay, 31);
        assert.equal(fullMonth.body.presentation.meta.throughDayExplicit, false);
        assert.equal(fullMonth.body.presentation.series.labels.length, 31);

        const badScopeBal = await getJson(
            server,
            '/api/finance/flux/read-only?scope=month&period=month-12&civilYear=2026&includeBalanceSeries=1',
            MILLENA
        );
        assert.equal(badScopeBal.status, 400);

        const badYear = await getJson(server, '/api/finance/flux/read-only?scope=year&civilYear=abc', MILLENA);
        assert.equal(badYear.status, 400);

        const badThrough = await getJson(
            server,
            '/api/finance/flux/read-only?scope=month&period=month-2&civilYear=2026&throughDay=31',
            MILLENA
        );
        assert.equal(badThrough.status, 400);
    } finally {
        server.close();
    }
});

test('cofrinhos read-only: contrato v2, query e isolamento', async () => {
    const server = await startTestServer();
    try {
        const ok = await getJson(server, '/api/finance/cofrinhos/read-only?chartYear=2026', MILLENA);
        assert.equal(ok.status, 200);
        assert.equal(ok.body.presentation.meta.version, 2);
        assert.equal(ok.body.presentation.meta.scope, 'user-expenses');
        assert.ok(ok.body.presentation.meta.semantics);
        assert.ok(Array.isArray(ok.body.presentation.buckets));
        assert.ok(Array.isArray(ok.body.presentation.ledger.rows));
        assert.ok(Array.isArray(ok.body.presentation.annualChart.points));
        assert.equal(ok.body.readOnlyMeta.readOnly, true);

        const badMonth = await getJson(server, '/api/finance/cofrinhos/read-only?throughYearMonth=2026-13', MILLENA);
        assert.equal(badMonth.status, 400);

        const outsider = await getJson(server, '/api/finance/cofrinhos/read-only', OUTSIDER);
        assert.equal(outsider.status, 200);
        assert.equal(outsider.body.presentation.buckets.length, 0);
        assert.equal(parseFloat(outsider.body.presentation.summary.totalContributed), 0);

        const alex = await getJson(server, '/api/finance/cofrinhos/read-only', ALEX);
        assert.equal(alex.status, 200);
        const millenaContrib = parseFloat(ok.body.presentation.summary.totalContributed);
        const alexContrib = parseFloat(alex.body.presentation.summary.totalContributed);
        assert.ok(Number.isFinite(millenaContrib));
        assert.ok(Number.isFinite(alexContrib));
    } finally {
        server.close();
    }
});

test('notifications read-only: contrato v1, bellCount e isolamento', async () => {
    const server = await startTestServer();
    try {
        const ok = await getJson(
            server,
            '/api/finance/notifications/read-only?horizonDays=14&includeUpcoming=1&upcomingLimit=4',
            MILLENA
        );
        assert.equal(ok.status, 200);
        assert.equal(ok.body.presentation.meta.version, 1);
        assert.equal(ok.body.presentation.meta.timeZone, 'America/Recife');
        assert.ok(typeof ok.body.presentation.bellCount === 'number');
        assert.ok(Array.isArray(ok.body.presentation.sections.persisted));
        assert.ok(Array.isArray(ok.body.presentation.sections.derivedAlerts));
        assert.ok(Array.isArray(ok.body.presentation.sections.actionRequired));
        assert.ok(Array.isArray(ok.body.presentation.sections.upcomingCommitments));
        assert.ok(
            ok.body.presentation.sections.actionRequired.some((x) => x.splitRequestId === 'f1111111-1111-1111-1111-111111111111')
        );
        assert.ok(
            !ok.body.presentation.sections.persisted.some((x) => x.kind === 'split_request'),
            'persistida split_request legada não duplica action do bundle'
        );
        assert.equal(ok.body.presentation.bandejaEligibleCount, ok.body.presentation.bellCount);
        assert.equal(ok.body.presentation.meta.legacySpendingAlerts, 'disabled');
        const manual =
            ok.body.presentation.sections.persisted.filter((p) => p.readState !== 'read').length +
            ok.body.presentation.sections.derivedAlerts.filter((p) => p.readState !== 'read').length +
            ok.body.presentation.sections.actionRequired.filter((p) => p.readState !== 'read').length;
        assert.equal(ok.body.presentation.bellCount, manual);

        const bad = await getJson(server, '/api/finance/notifications/read-only?horizonDays=99', MILLENA);
        assert.equal(bad.status, 400);

        const outsider = await getJson(server, '/api/finance/notifications/read-only', OUTSIDER);
        assert.equal(outsider.status, 200);
        assert.equal(outsider.body.presentation.sections.actionRequired.length, 0);
        assert.equal(outsider.body.presentation.sections.persisted.length, 0);

        process.env.FINANCE_ALLOW_TEST_CLOCK = '1';
        const clocked = await getJson(
            server,
            '/api/finance/notifications/read-only?referenceAt=2026-12-28T12:00:00.000Z',
            MILLENA
        );
        assert.equal(clocked.status, 200);
        delete process.env.FINANCE_ALLOW_TEST_CLOCK;

        const noClock = await getJson(
            server,
            '/api/finance/notifications/read-only?referenceAt=2026-12-28T12:00:00.000Z',
            MILLENA
        );
        assert.equal(noClock.status, 400);
    } finally {
        server.close();
    }
});

test('consulta não altera tabelas financeiras e a transação recusa escrita', async () => {
    const db = await import('../../../back/db.js');
    const client = await db.pool.connect();
    try {
        const before = await fingerprint(client);
        await buildFinanceDataPayloadReadOnly(MILLENA);
        const server = await startTestServer();
        try {
            await getJson(server, '/api/data/core/read-only', MILLENA);
            await getJson(server, '/api/trips/read-only', MILLENA);
            await getJson(server, `/api/trips/${LISBON_TRIP}/finance-movements/read-only`, MILLENA);
            await getJson(
                server,
                '/api/finance/presentation/read-only?period=month-12&civilYear=2026',
                MILLENA
            );
            await getJson(server, '/api/finance/cofrinhos/read-only', MILLENA);
            await getJson(
                server,
                '/api/finance/calendar/read-only?period=month-12&civilYear=2026&detailDay=15',
                MILLENA
            );
            await getJson(
                server,
                '/api/finance/wallet/read-only?period=month-12&civilYear=2026&throughDay=20',
                MILLENA
            );
            await getJson(
                server,
                '/api/finance/invoices/read-only?period=month-12&civilYear=2026&throughDay=20',
                MILLENA
            );
            await getJson(server, '/api/finance/notifications/read-only', MILLENA);
            await getJson(server, '/api/finance/flux/read-only?scope=month&civilYear=2026&period=month-12', MILLENA);
        } finally {
            server.close();
        }
        const after = await fingerprint(client);
        assert.equal(after, before);

        await assert.rejects(
            () =>
                withReadOnlyTransaction(async () => {
                    await query(`UPDATE expenses SET amount = 1 WHERE id = $1`, [
                        'e1111111-1111-1111-1111-111111111111'
                    ]);
                }),
            /read-only|somente leitura|cannot execute/i
        );
    } finally {
        client.release();
    }
});
