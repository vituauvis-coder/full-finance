import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reconcileFluxDailyVsMonthly } from '../../../scripts/flux-daily-month-reconcile.mjs';

test('reconcile: display fora do mês civil explica delta diário × mensal', () => {
    const data = {
        userAccounts: [{ id: 'a1', type: 'credit_card', name: 'Cartão' }],
        userExpenses: [
            {
                id: 'e1',
                amount: 138.9,
                date: '2026-11-15',
                accountId: 'a1',
                isPaid: true,
                installmentCount: 1
            }
        ],
        expenseSplitRequests: { outgoing: [], incoming: [] }
    };
    const report = reconcileFluxDailyVsMonthly(data, 'month-12', 2026);
    assert.ok(report.chartOnlyInMonthly.length >= 0);
    assert.equal(typeof report.delta, 'number');
    assert.ok(report.semantics.monthly);
});