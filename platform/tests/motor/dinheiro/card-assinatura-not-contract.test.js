import test from 'node:test';
import assert from 'node:assert/strict';
import {
    creditCardAssinaturaEffectiveInstallmentCount,
    expenseCategoryIsAssinatura,
    getCreditInstallmentState,
    isCardFaturaLinkedSubscription
} from '../../../../motor/dinheiro/credit-installments.js';

const inter = { id: 'c1', type: 'cartao_credito', closeDay: 1, dueDay: 5 };

test('categoria Assinaturas no cartão não vira contrato 12× no estado de parcelas', () => {
    const expense = {
        id: 'cloud',
        category: 'Assinaturas',
        subcategory: 'Apple',
        description: 'Cloud',
        amount: 19.9,
        installmentCount: 12,
        recurringMonthly: false,
        isPaid: true,
        date: '2026-12-07'
    };
    assert.equal(expenseCategoryIsAssinatura(expense), true);
    assert.equal(isCardFaturaLinkedSubscription(expense, inter), true);
    assert.equal(creditCardAssinaturaEffectiveInstallmentCount(expense, inter), 1);
    const st = getCreditInstallmentState(expense, inter, new Date(2026, 11, 20));
    assert.equal(st.total, 1);
    assert.equal(st.dueDates.length, 1);
});