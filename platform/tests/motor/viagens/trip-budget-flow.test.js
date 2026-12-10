import test from 'node:test';
import assert from 'node:assert/strict';
import { externalConfirmedAmount, suggestedFunding } from '../../../../motor/viagens/trip-budget-flow.js';

test('pix do cofrinho já entra confirmado', () => {
    const funding = suggestedFunding({ amount: 100, paidFromCofrinho: true });
    assert.deepEqual(funding, { fundingSource: 'cofrinho', fundingConfirmed: true });
    assert.equal(externalConfirmedAmount({ amount: 100, paidFromCofrinho: true }), 0);
});

test('renda mensal sem confirmação não reduz a meta', () => {
    const expense = { amount: 799, paymentMethod: 'credit_card', fundingSource: 'renda_mensal' };
    assert.equal(suggestedFunding(expense).fundingConfirmed, false);
    assert.equal(externalConfirmedAmount(expense), 0);
});

test('origem externa confirmada reduz só o valor confirmado', () => {
    const whole = {
        amount: 799,
        fundingSource: 'renda_mensal',
        fundingConfirmed: true
    };
    assert.equal(externalConfirmedAmount(whole), 799);

    const mixed = {
        amount: 900,
        installments: 3,
        spentOn: '2026-12-07',
        fundingSource: 'cofrinho',
        fundingConfirmed: true,
        installmentFunding: {
            '2026-12-07': 'cofrinho',
            '2027-01-07': 'renda_mensal',
            '2027-02-07': 'renda_mensal'
        }
    };
    assert.equal(externalConfirmedAmount(mixed), 600);
});