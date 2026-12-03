import test from 'node:test';
import assert from 'node:assert/strict';
import {
    firstInstallmentDueInListPeriod,
    getInstallmentDueDates,
    getInstallmentState,
    isInstallmentDuePaidForCashOut
} from '../../../motor/dinheiro/credit-installments.js';

test('cartão parcelado: parcela de mês futuro sem cashOut não está paga', () => {
    const purchase = new Date(2026, 9, 5); // 5 out 2026
    const dues = getInstallmentDueDates(purchase, 6, 1, 10);
    assert.ok(dues.length >= 2);
    const decDue = dues.find((d) => d.getFullYear() === 2026 && d.getMonth() === 11);
    assert.ok(decDue, 'deve haver vencimento em dez/2026');

    const expense = {
        date: purchase.toISOString(),
        installmentCount: 6,
        isPaid: true,
        cashOutConfirmedPeriods: JSON.stringify([])
    };
    const account = { type: 'credit', closeDay: 1, dueDay: 10 };
    const now = new Date(2026, 10, 21); // 21 nov 2026
    assert.equal(
        isInstallmentDuePaidForCashOut(expense, account, decDue, null, now),
        false
    );
});

test('firstInstallmentDueInListPeriod: vencimento no mês civil do filtro', () => {
    const purchase = new Date(2026, 8, 12);
    const dues = getInstallmentDueDates(purchase, 4, 1, 10);
    const st = {
        applies: true,
        total: 4,
        dueDates: dues
    };
    const listPeriod = {
        startDate: new Date(2026, 11, 1),
        endDate: new Date(2026, 11, 31, 23, 59, 59, 999)
    };
    const due = firstInstallmentDueInListPeriod(st, listPeriod);
    assert.ok(due);
    assert.equal(due.getFullYear(), 2026);
    assert.equal(due.getMonth(), 11);
});

test('cartão parcelado pendente: estado com vencimentos no contrato', () => {
    const purchase = new Date(2026, 8, 12);
    const expense = {
        date: purchase.toISOString(),
        installmentCount: 4,
        isPaid: true,
        cashOutConfirmedPeriods: JSON.stringify([])
    };
    const account = { type: 'credit', closeDay: 1, dueDay: 10 };
    const st = getInstallmentState(expense, account, new Date(2026, 10, 15));
    assert.ok(st.applies);
    assert.ok(st.dueDates.length >= 4);
});
