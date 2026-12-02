import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getInstallmentDueDates,
    isCardFaturaLinkedSubscription,
    isInstallmentDuePaidForCashOut
} from '../../../../motor/dinheiro/credit-installments.js';

test('assinatura no cartão só conta paga após confirmar vencimento da fatura', () => {
    const expense = {
        id: 'e1',
        amount: 19.9,
        installmentCount: 1,
        recurrenceGroupId: 'sub-1',
        isPaid: true,
        date: '2026-12-07'
    };
    const card = { id: 'c1', type: 'cartao_credito', closeDay: 1, dueDay: 5 };
    assert.equal(isCardFaturaLinkedSubscription(expense), true);
    const [due] = getInstallmentDueDates(new Date(2026, 11, 7), 1, 1, 5);
    assert.ok(due);
    const now = new Date(2026, 11, 20);
    assert.equal(isInstallmentDuePaidForCashOut(expense, card, due, null, now), false);
});