import test from 'node:test';
import assert from 'node:assert/strict';
import {
    civilMonthDateRangeIso,
    pluggyTransactionIsExpenseOutflow,
    pluggyTransactionExternalRef
} from '../../../../motor/dinheiro/pluggy-expense-sync.js';

test('civilMonthDateRangeIso — dezembro', () => {
    assert.deepEqual(civilMonthDateRangeIso(2025, 11), {
        dateFrom: '2025-12-01',
        dateTo: '2025-12-31'
    });
});

test('pluggyTransactionIsExpenseOutflow — débito', () => {
    assert.equal(pluggyTransactionIsExpenseOutflow({ type: 'DEBIT', amount: 10 }), true);
    assert.equal(pluggyTransactionIsExpenseOutflow({ type: 'CREDIT', amount: 10 }), false);
});

test('pluggyTransactionExternalRef', () => {
    assert.equal(pluggyTransactionExternalRef({ id: 'abc' }), 'pluggy:abc');
});