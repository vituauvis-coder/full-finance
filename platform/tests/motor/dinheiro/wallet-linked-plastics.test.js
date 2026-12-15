import test from 'node:test';
import assert from 'node:assert/strict';
import { missingLinkedPlasticTypes } from '../../../../motor/dinheiro/wallet-linked-plastics.js';

test('conta corrente com crédito e débito pede só o cartão de crédito', () => {
    const bank = {
        id: 'picpay',
        name: 'PicPay',
        type: 'conta_corrente',
        holderUserId: 'u1',
        walletFunctions: ['bank', 'credit', 'debit']
    };
    assert.deepEqual(missingLinkedPlasticTypes(bank, [bank]), ['cartao_credito']);
});

test('não duplica crédito que já existe com o mesmo nome e titular', () => {
    const bank = {
        id: 'itau-cc',
        name: 'Itaú',
        type: 'conta_corrente',
        holderUserId: 'u1',
        walletFunctions: ['bank', 'credit']
    };
    const card = {
        id: 'itau-ccard',
        name: 'Itaú',
        type: 'cartao_credito',
        holderUserId: 'u1',
        linkedAccountId: 'outra-conta'
    };
    assert.deepEqual(missingLinkedPlasticTypes(bank, [bank, card]), []);
});

test('plástico em si não pede outro plástico', () => {
    const card = {
        id: 'c',
        name: 'Inter',
        type: 'cartao_credito',
        walletFunctions: ['credit', 'debit']
    };
    assert.deepEqual(missingLinkedPlasticTypes(card, [card]), []);
});
