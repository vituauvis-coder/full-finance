import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildFinanceWalletReadPresentation } from '../../../../platform/dist/finance-canonical/index.mjs';

const accounts = [
    {
        id: 'bank-1',
        name: 'Banco',
        type: 'conta_corrente',
        balance: 1000,
        initialBalance: 1000,
        isPrimaryCash: true
    }
];

function baseData(overrides = {}) {
    return {
        userProfile: { id: 'u1', name: 'Test', currency: 'BRL', financePreferences: {} },
        userAccounts: accounts,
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

test('wallet read: meta e KPIs de saldo', () => {
    const data = baseData();
    const built = buildFinanceWalletReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        now: new Date('2026-12-20T12:00:00')
    });
    assert.equal(built.meta.version, 1);
    assert.equal(built.meta.civilMonth, 12);
    assert.ok(built.groups.length >= 1);
    assert.ok(built.availableCash.total.amount);
    assert.ok(built.accountBalance.total.amount);
    assert.equal(typeof built.summaryStats.limitUsagePct, 'number');
});

test('wallet read: investimento não entra no total displayCash de grupo investimento', () => {
    const data = baseData({
        userAccounts: [
            ...accounts,
            { id: 'inv-1', name: 'CDB', type: 'investimento', balance: 5000, initialBalance: 5000 }
        ]
    });
    const built = buildFinanceWalletReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        now: new Date('2026-12-31')
    });
    const invGroup = built.groups.find((g) => g.facets.some((f) => f.kind === 'investment'));
    assert.ok(invGroup);
    assert.equal(invGroup.displayCash, '0.00');
});

test('wallet read: availableCash bate com slices do canônico', () => {
    const data = baseData();
    const built = buildFinanceWalletReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        now: new Date('2026-12-20')
    });
    const sumSlices = built.availableCash.byAccount.reduce(
        (s, row) => s + parseFloat(row.amount),
        0
    );
    assert.equal(built.availableCash.total.amount, sumSlices.toFixed(2));
});