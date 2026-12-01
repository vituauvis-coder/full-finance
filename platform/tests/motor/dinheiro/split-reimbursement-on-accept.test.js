import assert from 'node:assert/strict';
import test from 'node:test';
import {
    shouldPostSplitReimbursementOnAccept,
    shouldPostSplitReimbursementOnRecipientPaid
} from '../../../../motor/dinheiro/split-reimbursement-on-accept.js';

test('aceite pendente (destinatário não pagou) não lança gain', () => {
    const d = shouldPostSplitReimbursementOnAccept({
        sourcePaymentType: 'conta_corrente',
        splitScope: 'FULL_EXPENSE',
        sourceInstallmentCount: 1,
        recipientExpenseIsPaid: false
    });
    assert.equal(d.post, false);
    assert.equal(d.settle, false);
    assert.equal(d.reason, 'recipient_unpaid');
});

test('aceite com parte paga — só líquido na saída (sem estorno)', () => {
    const d = shouldPostSplitReimbursementOnAccept({
        sourcePaymentType: 'conta_corrente',
        splitScope: 'FULL_EXPENSE',
        sourceInstallmentCount: 1,
        recipientExpenseIsPaid: true
    });
    assert.equal(d.post, false);
    assert.equal(d.settle, true);
    assert.equal(d.reason, 'net_expense_only');
});

test('cartão de crédito nunca “liquida” estorno', () => {
    const d = shouldPostSplitReimbursementOnAccept({
        sourcePaymentType: 'cartao_credito',
        splitScope: 'FULL_EXPENSE',
        sourceInstallmentCount: 1,
        recipientExpenseIsPaid: true
    });
    assert.equal(d.post, false);
    assert.equal(d.reason, 'credit_card');
});

test('parcelado FULL adia liquidação', () => {
    const d = shouldPostSplitReimbursementOnAccept({
        sourcePaymentType: 'conta_corrente',
        splitScope: 'FULL_EXPENSE',
        sourceInstallmentCount: 3,
        recipientExpenseIsPaid: true
    });
    assert.equal(d.post, false);
    assert.equal(d.reason, 'defer_installments');
});

test('marcar pago depois do aceite não cria gain', () => {
    const d = shouldPostSplitReimbursementOnRecipientPaid({
        sourcePaymentType: 'conta_corrente',
        splitScope: 'FULL_EXPENSE',
        sourceInstallmentCount: 1,
        splitStatus: 'ACCEPTED',
        alreadyHasGain: false
    });
    assert.equal(d.post, false);
    assert.equal(d.reason, 'net_expense_only');
});

test('marcar pago não relança se já existir gain legado', () => {
    const d = shouldPostSplitReimbursementOnRecipientPaid({
        sourcePaymentType: 'conta_corrente',
        splitScope: 'FULL_EXPENSE',
        sourceInstallmentCount: 1,
        splitStatus: 'ACCEPTED',
        alreadyHasGain: true
    });
    assert.equal(d.post, false);
    assert.equal(d.reason, 'already_posted');
});