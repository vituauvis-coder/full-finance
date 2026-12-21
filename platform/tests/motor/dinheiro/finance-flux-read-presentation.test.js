import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    buildFinanceFluxReadPresentation,
    FINANCE_FLUX_READ_PRESENTATION_VERSION
} from '../../../../platform/dist/finance-canonical/index.mjs';
import {
    buildYearFluxSeries,
    buildSelectedMonthDailySeries
} from '../../../../platform/dist/finance-canonical/index.mjs';
import { buildYearFluxSeries as buildYearFluxSeriesFront } from '../../../../front/src/frentes/dashboard/domain/fluxSeries.ts';
import { fetchYearChartBalanceSeries } from '../../../../motor/dinheiro/chart-month-balance.js';
import { computeWalletSaldoThroughCivilDay } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/walletSaldoByAccount.ts';
import { calendarWalletGains } from '../../../../platform/finance-canonical/src/frentes/calendar/calendarWalletGains.ts';
import { DEFAULT_DASHBOARD_FACETS } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/dashboardFacetDefaults.ts';
import {
    gainsWithSyntheticExpectedSplits,
    gainsForChartBalanceProjection
} from '../../../../platform/dist/finance-canonical/index.mjs';
import { acceptedOutgoingSplits } from '../../../../platform/dist/finance-canonical/index.mjs';
import { buildFluxReadParamsFromQuery } from '../../../../platform/dist/finance-canonical/index.mjs';

const NOW = new Date(2027, 0, 20, 12, 0, 0, 0);

function empty(overrides = {}) {
    return {
        userProfile: { id: 'u1', currency: 'BRL', financePreferences: {} },
        userAccounts: [
            {
                id: 'a1',
                name: 'Conta',
                type: 'conta_corrente',
                balance: 5000,
                initialBalance: 5000,
                isPrimaryCash: true
            }
        ],
        userExpenses: [],
        userGains: [],
        userCategories: { expenses: [], gains: [] },
        expenseSplitRequests: { outgoing: [], incoming: [] },
        cofrinhoBuckets: [],
        cofrinhoApplications: [],
        cofrinhoMonthlyBalances: [],
        ...overrides
    };
}

async function flux(data, params) {
    return buildFinanceFluxReadPresentation(data, { ...params, now: params.now ?? NOW });
}

test('flux read v1: meta, scope year, paridade buildYearFluxSeries', async () => {
    const data = empty({
        userGains: [
            { id: 'g1', amount: 3000, date: '2026-12-01', isPaid: true, category: 'Salário', accountId: 'a1' }
        ],
        userExpenses: [
            {
                id: 'e-fix',
                amount: 500,
                date: '2026-12-05',
                isPaid: true,
                accountId: 'a1',
                isFixed: true,
                installmentCount: 1
            },
            {
                id: 'e-extra',
                amount: 200,
                date: '2026-12-08',
                accountId: 'a1',
                installmentCount: 1
            }
        ]
    });
    const built = await flux(data, { scope: 'year', civilYear: 2026 });
    assert.equal(built.meta.version, FINANCE_FLUX_READ_PRESENTATION_VERSION);
    assert.equal(built.meta.scope, 'year');
    assert.equal(built.meta.semantics, 'fluxChart');
    assert.equal(built.meta.includeBalanceSeries, false);
    assert.equal(built.series.balanceEnd, undefined);
    assert.ok(built.meta.semanticsDoc.zeroVsUnavailable);

    const splits = acceptedOutgoingSplits(data.expenseSplitRequests);
    const gainsForFlux = gainsWithSyntheticExpectedSplits({
        period: 'current-year',
        civilYear: 2026,
        gains: data.userGains,
        expenses: data.userExpenses,
        accounts: data.userAccounts,
        splitBundle: data.expenseSplitRequests,
        now: NOW
    });
    const raw = buildYearFluxSeries(
        gainsForFlux,
        data.userExpenses,
        2026,
        undefined,
        data.userAccounts,
        splits
    );
    const decIndex = 11;
    assert.equal(built.series.gains[decIndex].amount, raw.gainData[decIndex].toFixed(2));
    assert.equal(built.series.expenses.fixed[decIndex].amount, raw.expenseFixedData[decIndex].toFixed(2));
    assert.equal(built.series.net[decIndex].amount, raw.netData[decIndex].toFixed(2));
    assert.equal(built.series.gains[decIndex].dataAvailable, true);
});

test('balanco ignora saídas extras (dez/2026)', async () => {
    const data = empty({
        userGains: [{ id: 'g1', amount: 5000, date: '2026-12-01', isPaid: true, accountId: 'a1' }],
        userExpenses: [
            {
                id: 'fix',
                amount: 1000,
                date: '2026-12-03',
                isPaid: true,
                isFixed: true,
                accountId: 'a1',
                installmentCount: 1
            },
            { id: 'ex', amount: 400, date: '2026-12-04', accountId: 'a1', installmentCount: 1 }
        ]
    });
    const built = await flux(data, { scope: 'year', civilYear: 2026 });
    const dec = 11;
    assert.equal(built.series.net[dec].amount, '4000.00');
    assert.equal(built.series.expenses.extra[dec].amount, '400.00');
});

test('scope month: sem throughDay = mês civil inteiro (mês corrente)', async () => {
    const now = new Date(2027, 0, 20, 12, 0, 0, 0);
    const data = empty({
        userGains: [{ id: 'g-fut', amount: 500, date: '2027-01-25', isPaid: false, accountId: 'a1' }]
    });
    const built = await flux(data, { scope: 'month', civilYear: 2027, period: 'month-1', now });
    assert.equal(built.meta.throughDay, 31);
    assert.equal(built.meta.throughDayExplicit, false);
    assert.equal(built.series.labels.length, 31);
    assert.equal(built.series.gains[24].amount, '500.00');
});

test('scope month: throughDay recorta série diária', async () => {
    const data = empty({
        userGains: [{ id: 'g1', amount: 100, date: '2027-01-10', isPaid: true, accountId: 'a1' }]
    });
    const built = await flux(data, {
        scope: 'month',
        civilYear: 2027,
        period: 'month-1',
        throughDay: 15
    });
    assert.equal(built.meta.civilMonth, 1);
    assert.equal(built.series.labels.length, 15);
    assert.equal(built.series.labels[14], '15');
});

test('includeBalanceSeries=1 só em scope year', async () => {
    const data = empty({
        userGains: [{ id: 'g1', amount: 2000, date: '2026-06-01', isPaid: true, accountId: 'a1' }]
    });
    const withBal = await flux(data, { scope: 'year', civilYear: 2026, includeBalanceSeries: true });
    assert.equal(withBal.meta.includeBalanceSeries, true);
    assert.equal(withBal.series.balanceEnd?.length, 12);
    assert.ok(
        withBal.series.balanceEnd.every(
            (c) => c.semantics === 'cashSaldoEndOfPeriod' && (c.dataAvailable === false || c.amount != null)
        )
    );

    const monthNoBal = await flux(data, {
        scope: 'month',
        civilYear: 2027,
        period: 'month-1',
        includeBalanceSeries: true
    });
    assert.equal(monthNoBal.series.balanceEnd, undefined);
});

test('jan/2027 dia 15: mês com série e meta throughDay', async () => {
    const data = empty({
        userGains: [
            {
                id: 'ms',
                amount: 1300,
                date: '2026-12-15',
                isPaid: true,
                accountId: 'a1',
                recurrenceGroupId: 'sal-b'
            }
        ]
    });
    const built = await flux(data, {
        scope: 'month',
        civilYear: 2027,
        period: 'month-1',
        throughDay: 15
    });
    assert.equal(built.meta.throughDay, 15);
    assert.equal(built.meta.throughDayExplicit, true);
    const day15 = built.series.labels.indexOf('15');
    assert.ok(day15 >= 0);
});

test('buildFluxReadParamsFromQuery: validações', () => {
    assert.throws(() => buildFluxReadParamsFromQuery({ scope: 'week' }), /scope inválido/);
    assert.throws(
        () => buildFluxReadParamsFromQuery({ scope: 'month', civilYear: 2026 }),
        /period obrigatório/
    );
    assert.throws(
        () =>
            buildFluxReadParamsFromQuery({
                scope: 'month',
                period: 'month-2',
                civilYear: 2026,
                throughDay: 31
            }),
        /throughDay inválido para o mês civil/
    );
    assert.throws(
        () => buildFluxReadParamsFromQuery({ scope: 'month', period: 'month-1', includeBalanceSeries: '1' }),
        /includeBalanceSeries/
    );
    const ok = buildFluxReadParamsFromQuery({ scope: 'year', civilYear: 2026 });
    assert.equal(ok.includeBalanceSeries, false);
});

async function yearBalanceViaChartMotor(data, civilYear, now) {
    const expenses = data.userExpenses ?? [];
    const accounts = data.userAccounts ?? [];
    const profile = data.userProfile ?? null;
    const splitRequests = acceptedOutgoingSplits(data.expenseSplitRequests);
    const gainsForBalanceProj = gainsForChartBalanceProjection({
        civilYear,
        gains: data.userGains ?? [],
        expenses,
        accounts,
        splitBundle: data.expenseSplitRequests,
        now
    });
    return fetchYearChartBalanceSeries(
        civilYear,
        now,
        async (_start, end) => {
            const mi = end.getMonth();
            const day = end.getDate();
            const walletGains = calendarWalletGains(data, {
                view: 'month',
                monthIndex: mi,
                civilYear,
                now
            });
            const saldo = computeWalletSaldoThroughCivilDay(data, civilYear, mi, day, {
                now,
                gainsInPeriod: walletGains
            });
            return Number.isFinite(saldo) ? saldo : null;
        },
        gainsForBalanceProj,
        expenses,
        accounts,
        profile,
        splitRequests
    );
}

test('balanceEnd ≡ fetchYearChartBalanceSeries (passado, corrente, futuro)', async () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = empty({
        userGains: [
            { id: 'g-past', amount: 4000, date: '2026-06-30', isPaid: true, accountId: 'a1' },
            { id: 'g-fut', amount: 3000, date: '2027-01-05', isPaid: false, accountId: 'a1', category: 'Salário' }
        ],
        userExpenses: [
            {
                id: 'e-past',
                amount: 800,
                date: '2026-06-10',
                isPaid: true,
                accountId: 'a1',
                installmentCount: 1
            },
            {
                id: 'e-dec',
                amount: 200,
                date: '2026-12-15',
                isPaid: true,
                accountId: 'a1',
                installmentCount: 1
            }
        ]
    });
    const built = await flux(data, { scope: 'year', civilYear: 2026, includeBalanceSeries: true, now });
    const ref = await yearBalanceViaChartMotor(data, 2026, now);
    assert.equal(built.series.balanceEnd.length, 12);
    for (let mi = 0; mi < 12; mi++) {
        const api = built.series.balanceEnd[mi];
        const raw = ref[mi];
        if (raw == null || !Number.isFinite(raw)) {
            assert.equal(api.dataAvailable, false);
        } else {
            assert.equal(api.amount, Number(raw).toFixed(2));
        }
    }
    assert.ok(built.series.balanceEnd[5].dataAvailable);
    assert.ok(built.series.balanceEnd[11].dataAvailable);
});

test('meta.perf expõe fluxSeriesMs e balanceSeriesMs', async () => {
    const data = empty({
        userGains: [{ id: 'g1', amount: 2000, date: '2026-06-01', isPaid: true, accountId: 'a1' }]
    });
    const built = await flux(data, { scope: 'year', civilYear: 2026, includeBalanceSeries: true });
    assert.ok(built.meta.perf.fluxSeriesMs >= 0);
    assert.ok(built.meta.perf.balanceSeriesMs >= 0);
});

test('DEFAULT_DASHBOARD_FACETS alinha meta.webParity', async () => {
    const built = await flux(empty(), { scope: 'year', civilYear: 2026 });
    assert.deepEqual(built.meta.webParity.facets.gains, [...DEFAULT_DASHBOARD_FACETS.gains]);
    assert.equal(built.meta.webParity.customFiltersInV1, false);
});

test('front reexport ≡ platform buildYearFluxSeries (facetas padrão)', () => {
    const data = empty({
        userGains: [{ id: 'g', amount: 10, date: '2026-01-01', isPaid: true, accountId: 'a1' }]
    });
    const splits = [];
    const gains = gainsWithSyntheticExpectedSplits({
        period: 'current-year',
        civilYear: 2026,
        gains: data.userGains,
        expenses: data.userExpenses,
        accounts: data.userAccounts,
        now: NOW
    });
    const facets = DEFAULT_DASHBOARD_FACETS;
    const a = buildYearFluxSeries(gains, data.userExpenses, 2026, facets, data.userAccounts, splits);
    const b = buildYearFluxSeriesFront(gains, data.userExpenses, 2026, facets, data.userAccounts, splits);
    assert.deepEqual(a.gainData, b.gainData);
});