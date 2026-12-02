import assert from 'node:assert/strict';
import test from 'node:test';
import {
    detectFullSplitSmallerThanInstallment,
    proportionalNetPerMonthAfterSmallFullSplit,
    expenseSplitOpenContextFromRow
} from '../../../front/src/frentes/dinheiro/domain/expenseSplitUi.ts';

test('empréstimo parcelado abre rateio como parcela específica', () => {
    const row = {
        id: 'loan1',
        amount: 14100,
        installmentCount: 12,
        category: 'Empréstimo',
        subcategory: 'Empréstimo'
    };
    assert.equal(expenseSplitOpenContextFromRow(row).scope, 'INSTALLMENT');
});

test('detecta rateio FULL menor que uma parcela (Reforma)', () => {
    const expense = { id: 'e', amount: 14100, installmentCount: 12 };
    const splits = [
        {
            status: 'ACCEPTED',
            splitScope: 'FULL_EXPENSE',
            sourceExpenseId: 'e',
            amount: 587.5
        }
    ];
    const hint = detectFullSplitSmallerThanInstallment(expense, splits);
    assert.ok(hint);
    assert.equal(Math.round(hint.monthlyGross * 100), 117500);
    const net = proportionalNetPerMonthAfterSmallFullSplit(hint);
    assert.ok(Math.abs(net - 587.5) < 0.02);
});