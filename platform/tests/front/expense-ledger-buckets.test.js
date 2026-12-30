import assert from 'node:assert/strict';
import test from 'node:test';

import {
    buildExpenseInvoiceBundles,
    expenseBelongsInFixedLedgerTab,
    expenseInvoiceLineAppearsPaid,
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

test('fatura paga no vencimento: assinatura com data de cobrança diferente continua Pago', () => {
    const card = { id: 'picpay', type: 'cartao_credito', name: 'PicPay', closeDay: 7, dueDay: 15 };
    const byCard = new Map([['picpay', card]]);
    const prime = {
        id: 'prime',
        accountId: 'picpay',
        category: 'Assinaturas',
        description: 'Prime + PicPay',
        amount: 24.9,
        date: '2026-12-06',
        installmentCount: 1,
        recurringMonthly: true,
        isPaid: true,
        cashOutConfirmedPeriods: JSON.stringify(['2026-12-15'])
    };
    const start = new Date(2026, 11, 1, 0, 0, 0, 0);
    const end = new Date(2026, 11, 31, 23, 59, 59, 999);
    const now = new Date(2026, 11, 27, 12, 0, 0, 0);
    const displayIso = () => new Date(2026, 11, 6, 12, 0, 0, 0).toISOString();

    assert.equal(
        expenseInvoiceLineAppearsPaid(
            prime,
            byCard,
            displayIso,
            null,
            [prime],
            undefined,
            { startDate: start, endDate: end },
            now
        ),
        true
    );

    const bundles = buildExpenseInvoiceBundles(
        [prime],
        byCard,
        () => 'PicPay',
        displayIso,
        undefined,
        start,
        end,
        null,
        [prime]
    );
    assert.equal(bundles[0]?.summary.isPaid, true);
});

test('fatura paga: assinatura recorrente do mês anterior usa o vencimento confirmado', () => {
    const card = { id: 'inter', type: 'cartao_credito', name: 'Inter', closeDay: 1, dueDay: 7 };
    const byCard = new Map([['inter', card]]);
    const melimais = {
        id: 'melimais',
        accountId: 'inter',
        category: 'Assinaturas',
        description: 'Melimais',
        amount: 10,
        date: '2026-11-26',
        installmentCount: 1,
        recurringMonthly: true,
        isPaid: true,
        cashOutConfirmedPeriods: JSON.stringify(['2026-12-07'])
    };
    const start = new Date(2026, 11, 1, 0, 0, 0, 0);
    const end = new Date(2026, 11, 31, 23, 59, 59, 999);
    const now = new Date(2026, 11, 27, 12, 0, 0, 0);
    const displayIso = () => new Date(2026, 11, 26, 12, 0, 0, 0).toISOString();

    assert.equal(
        expenseInvoiceLineAppearsPaid(
            melimais,
            byCard,
            displayIso,
            null,
            [melimais],
            undefined,
            { startDate: start, endDate: end },
            now
        ),
        true
    );
});

test('fatura de dezembro paga: assinatura cobrada após o fechamento continua Pago', () => {
    const card = { id: 'inter', type: 'cartao_credito', name: 'Inter', closeDay: 1, dueDay: 7 };
    const byCard = new Map([['inter', card]]);
    const amazon = {
        id: 'amazon',
        accountId: 'inter',
        category: 'Assinaturas',
        description: 'Amazon Music',
        amount: 13.9,
        date: '2026-12-07',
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
            '2026-11',
            '2026-12'
        ])
    };
    const start = new Date(2026, 11, 1, 0, 0, 0, 0);
    const end = new Date(2026, 11, 31, 23, 59, 59, 999);
    const now = new Date(2026, 11, 30, 12, 0, 0, 0);
    const displayIso = () => new Date(2026, 11, 7, 12, 0, 0, 0).toISOString();

    assert.equal(
        expenseInvoiceLineAppearsPaid(
            amazon,
            byCard,
            displayIso,
            null,
            [amazon],
            undefined,
            { startDate: start, endDate: end },
            now
        ),
        true
    );

    const bundles = buildExpenseInvoiceBundles(
        [amazon],
        byCard,
        () => 'Inter',
        displayIso,
        undefined,
        start,
        end,
        null,
        [amazon]
    );
    assert.equal(bundles[0]?.summary.isPaid, true);

    const janStart = new Date(2027, 0, 1, 0, 0, 0, 0);
    const janEnd = new Date(2027, 0, 31, 23, 59, 59, 999);
    assert.equal(
        expenseInvoiceLineAppearsPaid(
            amazon,
            byCard,
            () => new Date(2027, 0, 7, 12, 0, 0, 0).toISOString(),
            null,
            [amazon],
            undefined,
            { startDate: janStart, endDate: janEnd },
            now
        ),
        false
    );
});