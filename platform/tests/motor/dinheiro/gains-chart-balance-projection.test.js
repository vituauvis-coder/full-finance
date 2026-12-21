import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchYearChartBalanceSeries } from '../../../../motor/dinheiro/chart-month-balance.js';
import { sumProjectedGainsForCalendarMonth } from '../../../../motor/dinheiro/projected-gains.js';
import { gainsForChartBalanceProjection } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/syntheticSplitGains.ts';
import { gainCountsAsIncome } from '../../../../platform/finance-canonical/src/frentes/dinheiro/domain/gainIncome.ts';
import { sumOutflowsProjectedForCalendarMonth } from '../../../../motor/dinheiro/projected-outflows.js';
import { acceptedOutgoingSplits } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/splitRequestsForBalance.ts';
import { computeWalletSaldoThroughCivilDay } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/walletSaldoByAccount.ts';
import { calendarWalletGains } from '../../../../platform/finance-canonical/src/frentes/calendar/calendarWalletGains.ts';

function baseData(overrides = {}) {
    return {
        userProfile: { id: 'u1', currency: 'BRL', financePreferences: {} },
        userAccounts: [
            {
                id: 'bank',
                name: 'CC',
                type: 'conta_corrente',
                balance: 10000,
                initialBalance: 10000,
                isPrimaryCash: true
            },
            {
                id: 'vr',
                name: 'VR',
                type: 'refeicao',
                balance: 500,
                initialBalance: 500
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

function gainsProj(data, civilYear, now) {
    return gainsForChartBalanceProjection({
        civilYear,
        gains: data.userGains ?? [],
        expenses: data.userExpenses ?? [],
        accounts: data.userAccounts ?? [],
        splitBundle: data.expenseSplitRequests,
        now
    });
}

test('salário recorrente não persistido entra na projeção futura', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = baseData({
        userGains: [
            { id: 's1', amount: 5000, date: '2026-09-05', category: 'Salário', isPaid: true, accountId: 'bank' },
            { id: 's2', amount: 5000, date: '2026-10-05', category: 'Salário', isPaid: true, accountId: 'bank' },
            { id: 's3', amount: 5000, date: '2026-11-05', category: 'Salário', isPaid: true, accountId: 'bank' }
        ]
    });
    const expanded = gainsProj(data, 2027, now);
    const mo = { start: new Date(2027, 0, 1), end: new Date(2027, 0, 31, 23, 59, 59, 999) };
    assert.ok(sumProjectedGainsForCalendarMonth(mo, expanded) >= 5000);
});

test('receita futura já persistida — sem dupla contagem no mês', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = baseData({
        userGains: [
            { id: 's1', amount: 5000, date: '2026-09-05', category: 'Salário', isPaid: true, accountId: 'bank' },
            { id: 's2', amount: 5000, date: '2026-10-05', category: 'Salário', isPaid: true, accountId: 'bank' },
            { id: 's3', amount: 5000, date: '2026-11-05', category: 'Salário', isPaid: true, accountId: 'bank' },
            { id: 'jan27', amount: 5200, date: '2027-01-05', category: 'Salário', isPaid: false, accountId: 'bank' }
        ]
    });
    const expanded = gainsProj(data, 2027, now);
    const mo = { start: new Date(2027, 0, 1), end: new Date(2027, 0, 31, 23, 59, 59, 999) };
    assert.equal(sumProjectedGainsForCalendarMonth(mo, expanded), 5200);
});

test('benefícios VR não somam no vetor de projeção de caixa', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = baseData({
        userGains: [
            { id: 'v1', amount: 800, date: '2026-09-01', category: 'VR', isPaid: true, accountId: 'vr' },
            { id: 'v2', amount: 800, date: '2026-10-01', category: 'VR', isPaid: true, accountId: 'vr' },
            { id: 'v3', amount: 800, date: '2026-11-01', category: 'VR', isPaid: true, accountId: 'vr' }
        ]
    });
    const expanded = gainsProj(data, 2027, now);
    const mo = { start: new Date(2027, 0, 1), end: new Date(2027, 0, 31, 23, 59, 59, 999) };
    assert.equal(sumProjectedGainsForCalendarMonth(mo, expanded), 0);
});

test('estornos de split e expectativas sintéticas ficam fora do caixa projetado', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = baseData({
        userExpenses: [
            {
                id: 'ex1',
                amount: 300,
                date: '2026-12-01',
                accountId: 'bank',
                installmentCount: 1
            }
        ],
        expenseSplitRequests: {
            outgoing: [
                {
                    id: 'sp1',
                    status: 'accepted',
                    settledAt: '2026-12-02',
                    owedAmount: 150,
                    payerContactId: 'c1',
                    expenseId: 'ex1'
                }
            ],
            incoming: []
        },
        userGains: [
            {
                id: 'estorno',
                amount: 150,
                date: '2026-12-05',
                accountId: 'bank',
                category: 'Reembolsos',
                description: 'Estorno parcial — ex1',
                relatedExpenseId: 'ex1',
                isPaid: true
            }
        ]
    });
    const expanded = gainsProj(data, 2026, now);
    assert.ok(expanded.every((g) => gainCountsAsIncome(g)));
    assert.ok(!expanded.some((g) => String(g.description ?? '').toLowerCase().includes('expectativa')));
});

test('recorrência mensal indefinida entra nas saídas projetadas mês a mês', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const expenses = [
        {
            id: 'fix',
            amount: 1000,
            date: '2026-01-05',
            recurringMonthly: true,
            accountId: 'bank',
            installmentCount: 1
        }
    ];
    const accounts = [{ id: 'bank', type: 'conta_corrente', name: 'CC' }];
    const jan = { start: new Date(2027, 0, 1), end: new Date(2027, 0, 31, 23, 59, 59, 999) };
    const feb = { start: new Date(2027, 1, 1), end: new Date(2027, 1, 28, 23, 59, 59, 999) };
    assert.equal(sumOutflowsProjectedForCalendarMonth(jan, expenses, accounts, now), 1000);
    assert.equal(sumOutflowsProjectedForCalendarMonth(feb, expenses, accounts, now), 1000);
});

test('virada de ano: projeção 2027 usa base dez/2026', async () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = baseData({
        userGains: [
            { id: 's1', amount: 5000, date: '2026-09-05', category: 'Salário', isPaid: true, accountId: 'bank' },
            { id: 's2', amount: 5000, date: '2026-10-05', category: 'Salário', isPaid: true, accountId: 'bank' },
            { id: 's3', amount: 5000, date: '2026-11-05', category: 'Salário', isPaid: true, accountId: 'bank' }
        ]
    });
    const hist2026 = await fetchYearChartBalanceSeries(
        2026,
        now,
        async () => 12000,
        gainsProj(data, 2026, now),
        [],
        data.userAccounts,
        data.userProfile,
        []
    );
    assert.equal(hist2026[11], 12000);
});

test('saldos históricos inalterados — mês passado só fetchBalance', async () => {
    const now = new Date(2026, 5, 15, 12, 0, 0, 0);
    const data = baseData({
        userGains: [
            { id: 's1', amount: 5000, date: '2026-01-05', category: 'Salário', isPaid: true, accountId: 'bank' },
            { id: 's2', amount: 5000, date: '2026-02-05', category: 'Salário', isPaid: true, accountId: 'bank' },
            { id: 's3', amount: 5000, date: '2026-03-05', category: 'Salário', isPaid: true, accountId: 'bank' }
        ]
    });
    let fetchCalls = 0;
    const series = await fetchYearChartBalanceSeries(
        2026,
        now,
        async () => {
            fetchCalls += 1;
            return 7777;
        },
        gainsProj(data, 2026, now),
        [],
        data.userAccounts,
        data.userProfile,
        []
    );
    assert.equal(series[0], 7777);
    assert.equal(series[5], 7777);
    assert.ok(fetchCalls >= 7, 'meses até jun/2026 usam perna wallet/fetch');
});