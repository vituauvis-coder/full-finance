import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDayDetailItems } from '../../../../motor/dinheiro/cash-heatmap.js';

const inter = { id: 'c1', type: 'cartao_credito', closeDay: 1, dueDay: 7, linkedAccountId: 'bank', name: 'Inter' };
const bank = { id: 'bank', name: 'Inter PF', type: 'conta_corrente' };

test('extrato inclui pagamento de fatura no dia do débito', () => {
    const expense = {
        id: 'e1',
        amount: 100,
        installmentCount: 1,
        category: 'Assinaturas',
        date: '2026-11-15',
        accountId: 'c1',
        cashOutConfirmedPeriods: JSON.stringify(['2026-12-07']),
        cashOutPaidOn: JSON.stringify({ '2026-12-07': '2026-12-04' })
    };
    const now = new Date(2026, 11, 4, 15, 0, 0, 0);
    const extratoItems = buildDayDetailItems([expense], [], [inter, bank], 2026, 11, 4, {
        now,
        extrato: true
    });
    assert.equal(extratoItems.filter((i) => i.cardInvoicePayment).length, 0);

    const saldoItems = buildDayDetailItems([expense], [], [inter, bank], 2026, 11, 4, {
        now,
        cashSaldo: true
    });
    const pay = saldoItems.filter((i) => i.cardInvoicePayment);
    assert.equal(pay.length, 1);
    assert.equal(pay[0].linkedCashAccountId, 'bank');
    assert.ok(pay[0].amount > 0);
});