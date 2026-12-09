import assert from 'node:assert/strict';
import test from 'node:test';
import { cashOutExtratoDebitDate, getCreditCardCumulativeCashOutThrough } from '../../../../motor/dinheiro/credit-installments.js';
import { listCardCashOutExtratoLinesForCivilDay } from '../../../../motor/dinheiro/card-cash-out-extrato.js';

const inter = { id: 'c1', type: 'cartao_credito', closeDay: 1, dueDay: 7, linkedAccountId: 'bank' };
const bank = { id: 'bank', name: 'Inter CC', type: 'conta_corrente' };

test('pagamento antecipado debita no dia da confirmação, não no vencimento', () => {
    const expense = {
        id: 'e1',
        amount: 100,
        installmentCount: 3,
        date: '2026-10-05',
        accountId: 'c1',
        cashOutConfirmedPeriods: JSON.stringify(['2026-12-07']),
        cashOutPaidOn: JSON.stringify({ '2026-12-07': '2026-12-04' })
    };
    const due = new Date(2026, 11, 7, 12, 0, 0, 0);
    const now = new Date(2026, 11, 4, 15, 0, 0, 0);
    const debitDay = cashOutExtratoDebitDate(expense, inter, due, null, now);
    assert.ok(debitDay);
    assert.equal(debitDay.getDate(), 4);
    assert.equal(debitDay.getMonth(), 11);

    const asOf = new Date(2026, 11, 4, 23, 59, 59, 999);
    const cum = getCreditCardCumulativeCashOutThrough(expense, inter, asOf, null);
    assert.ok(cum > 0);

    const lines = listCardCashOutExtratoLinesForCivilDay(
        [inter, bank],
        [expense],
        2026,
        11,
        4,
        { now }
    );
    assert.equal(lines.length, 1);
    assert.equal(lines[0].linkedCashAccountId, 'bank');
    assert.ok(lines[0].amount > 0);
});

test('período confirmado antecipado sem cashOutPaidOn debita hoje', () => {
    const expense = {
        id: 'e2',
        amount: 50,
        installmentCount: 1,
        category: 'Assinaturas',
        subcategory: 'Cloud',
        date: '2026-11-01',
        accountId: 'c1',
        cashOutConfirmedPeriods: JSON.stringify(['2026-12-07'])
    };
    const due = new Date(2026, 11, 7, 12, 0, 0, 0);
    const now = new Date(2026, 11, 4, 15, 0, 0, 0);
    const debitDay = cashOutExtratoDebitDate(expense, inter, due, null, now);
    assert.ok(debitDay);
    assert.equal(debitDay.getDate(), 4);
});