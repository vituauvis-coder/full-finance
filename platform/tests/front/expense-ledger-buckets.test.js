import assert from 'node:assert/strict';
import test from 'node:test';

import {
    expenseBelongsInFixedLedgerTab,
    splitExpenseLedgerRows
} from '../../../front/src/frentes/dinheiro/domain/expenseLedgerBuckets.ts';

const cardAcc = { id: 'card1', type: 'cartao_credito', name: 'Nubank' };
const bankAcc = { id: 'bank1', type: 'conta_corrente', name: 'Itaú' };
const byId = new Map([
    ['card1', cardAcc],
    ['bank1', bankAcc]
]);

test('fixas: aluguel em conta entra na aba; parcela de cartão não', () => {
    const rent = {
        id: 'e1',
        accountId: 'bank1',
        amount: 2000,
        isFixed: true,
        installmentCount: 1
    };
    const parcel = {
        id: 'e2',
        accountId: 'card1',
        amount: 150,
        isFixed: true,
        installmentCount: 6,
        __instRow: true
    };
    assert.equal(expenseBelongsInFixedLedgerTab(rent, byId), true);
    assert.equal(expenseBelongsInFixedLedgerTab(parcel, byId), false);
});

test('fixas: linha virtual de mensalidade em conta (lista expandida) entra na aba', () => {
    const pucInst = {
        id: 'puc::inst-2027-01-02',
        accountId: 'bank1',
        category: 'Educação',
        description: 'PUC',
        amount: 3120,
        installmentCount: 12,
        isFixed: true,
        __instRow: true,
        __instParcelAmount: 260
    };
    assert.equal(expenseBelongsInFixedLedgerTab(pucInst, byId), true);
    const split = splitExpenseLedgerRows([pucInst], byId);
    assert.equal(split.essential.length, 1);
    assert.equal(split.other.length, 0);
});

test('empréstimo e mensalidade N× em conta entram em Despesas fixas', () => {
    const loan = {
        id: 'loan',
        accountId: 'bank1',
        category: 'Casa',
        subcategory: 'Emprestimo da reforma',
        amount: 12000,
        installmentCount: 24
    };
    const puc = {
        id: 'puc',
        accountId: 'bank1',
        category: 'Educação',
        description: 'PUC',
        amount: 6240,
        installmentCount: 24
    };
    assert.equal(expenseBelongsInFixedLedgerTab(loan, byId), true);
    assert.equal(expenseBelongsInFixedLedgerTab(puc, byId), true);
    const split = splitExpenseLedgerRows([loan, puc], byId);
    assert.equal(split.essential.length, 2);
});

test('assinatura 1x no cartão só aparece em faturas (não duplica em fixas)', () => {
    const sub = { id: 'e3', accountId: 'card1', amount: 49.9, isFixed: true, installmentCount: 1 };
    assert.equal(expenseBelongsInFixedLedgerTab(sub, byId), false);
    const split = splitExpenseLedgerRows([sub], byId);
    assert.equal(split.essential.length, 0);
    assert.equal(split.faturaLines.length, 1);
});