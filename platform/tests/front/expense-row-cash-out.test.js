import test from 'node:test';
import assert from 'node:assert/strict';
import {
    canConfirmInstallmentPeriodForCashOut,
    firstInstallmentDueInListPeriod,
    getInstallmentDueDates,
    getInstallmentState,
    isInstallmentDuePaidForCashOut
} from '../../../motor/dinheiro/credit-installments.js';

test('conta parcelada: pode confirmar parcela com vencimento à frente', () => {
    const due = new Date(2026, 11, 7, 12, 0, 0, 0);
    const expense = {
        date: '2026-01-07',
        installmentCount: 24,
        cashOutConfirmedPeriods: JSON.stringify([])
    };
    const account = { type: 'checking' };
    const now = new Date(2026, 11, 4, 12, 0, 0, 0);
    assert.equal(canConfirmInstallmentPeriodForCashOut(expense, account, due, null, now), true);
});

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
    const futureDue = dues.find((d) => d.getTime() > now.getTime());
    if (futureDue) {
        assert.equal(canConfirmInstallmentPeriodForCashOut(expense, account, futureDue, null, now), true);
    }
    assert.equal(canConfirmInstallmentPeriodForCashOut(expense, account, decDue, null, now), true);
});

test('cartão à vista em aberto pode ser marcado pago com a fatura', () => {
    const expense = {
        date: '2026-11-26',
        installmentCount: 1,
        category: 'Assinaturas',
        isPaid: false,
        cashOutConfirmedPeriods: JSON.stringify([])
    };
    const account = { type: 'credit', closeDay: 1, dueDay: 7 };
    const due = new Date(2026, 11, 7, 12, 0, 0, 0);
    const now = new Date(2026, 11, 8, 12, 0, 0, 0);
    assert.equal(isInstallmentDuePaidForCashOut(expense, account, due, null, now), false);
    assert.equal(canConfirmInstallmentPeriodForCashOut(expense, account, due, null, now), true);
});

test('recorrente mensal na conta: mês passado sem clique não está pago', () => {
    const expense = {
        date: '2026-01-11',
        installmentCount: 1,
        recurringMonthly: true,
        isPaid: false,
        cashOutConfirmedPeriods: JSON.stringify([
            '2026-01',
            '2026-02',
            '2026-03',
            '2026-04',
            '2026-05',
            '2026-06',
            '2026-07',
            '2026-08',
            '2026-09',
            '2026-10',
            '2026-11'
        ])
    };
    const account = { type: 'checking' };
    const now = new Date(2026, 11, 15, 12, 0, 0, 0);
    const december = new Date(2026, 11, 11, 12, 0, 0, 0);
    const november = new Date(2026, 10, 11, 12, 0, 0, 0);
    assert.equal(isInstallmentDuePaidForCashOut(expense, account, december, null, now), false);
    assert.equal(isInstallmentDuePaidForCashOut(expense, account, november, null, now), true);
    assert.equal(canConfirmInstallmentPeriodForCashOut(expense, account, december, null, now), true);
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
