import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    buildExpenseInvoiceBundles,
    splitExpenseLedgerRows
} from '../../../finance-canonical/src/frentes/dinheiro/domain/expenseLedgerBuckets.ts';
import { expenseRowDisplayDate } from '../../../finance-canonical/src/lib/filterExpensesInPeriod.ts';
import { expenseRowAppearsPaid } from '../../../finance-canonical/src/lib/expenseRowCashOut.ts';
import {
    buildFinanceCanonicalPresentation,
    buildFinanceInvoicesReadPresentation
} from '../../../dist/finance-canonical/index.mjs';

const NOW = new Date(2026, 11, 20, 12, 0, 0, 0);

function card(id, extra = {}) {
    return {
        id,
        name: extra.name ?? 'Cartão',
        type: 'cartao_credito',
        linkedAccountId: 'bank-1',
        limit: 5000,
        closeDay: extra.closeDay ?? 3,
        dueDay: extra.dueDay ?? 10,
        ...extra
    };
}

function bundlesForMonth(data, period, civilYear, now = NOW) {
    const accounts = data.userAccounts ?? [];
    const accountById = new Map(accounts.map((a) => [String(a.id), a]));
    const expenses = data.userExpenses ?? [];
    const { startDate, endDate } = (() => {
        const mi = parseInt(String(period).replace('month-', ''), 10) - 1;
        return {
            startDate: new Date(civilYear, mi, 1, 0, 0, 0, 0),
            endDate: new Date(civilYear, mi + 1, 0, 23, 59, 59, 999)
        };
    })();
    const rows = expenses.filter((e) => {
        const acc = accountById.get(String(e.accountId ?? ''));
        return acc && acc.type === 'cartao_credito';
    });
    const { faturaLines } = splitExpenseLedgerRows(rows, accountById);
    return buildExpenseInvoiceBundles(
        faturaLines,
        accountById,
        (id) => accountById.get(String(id))?.name ?? 'Cartão',
        (m) => {
            const acc = accountById.get(String(m.accountId ?? ''));
            return expenseRowDisplayDate(m, acc, period, civilYear).toISOString();
        },
        undefined,
        startDate,
        endDate,
        data.userProfile,
        expenses,
        now
    );
}

function bank(id) {
    return {
        id,
        name: 'Conta',
        type: 'conta_corrente',
        balance: 0,
        initialBalance: 0,
        isPrimaryCash: true
    };
}

test('fatura paga: cashOut no due do mês (não no label) alinha cabeçalho ao extrato', () => {
    const data = {
        userProfile: { id: 'u1', currency: 'BRL' },
        userAccounts: [
            bank('bank-1'),
            card('inter-pj', { name: 'Inter PJ', dueDay: 10, closeDay: 3, linkedAccountId: 'bank-1' })
        ],
        userExpenses: [
            {
                id: 'compra-nov',
                amount: 250,
                date: '2026-11-18',
                isPaid: false,
                accountId: 'inter-pj',
                installmentCount: 1,
                cashOutConfirmedPeriods: JSON.stringify(['2026-12-10'])
            }
        ]
    };
    const listPeriod = {
        startDate: new Date(2026, 11, 1),
        endDate: new Date(2026, 11, 31, 23, 59, 59, 999)
    };
    const acc = data.userAccounts.find((a) => a.id === 'inter-pj');
    const line = data.userExpenses[0];
    assert.equal(
        expenseRowAppearsPaid(line, acc, data.userProfile, listPeriod, NOW),
        true
    );
    const bundles = bundlesForMonth(data, 'month-12', 2026);
    assert.equal(bundles.length, 1);
    assert.equal(bundles[0].summary.isPaid, true);
    const pres = buildFinanceCanonicalPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        throughDay: 20,
        now: NOW
    });
    const bundle = pres.outflows.buckets.invoices.bundles[0];
    assert.equal(bundle.payment.isPaid, true);
    const inv = buildFinanceInvoicesReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        throughDay: 20,
        now: NOW
    });
    assert.equal(inv.bundles[0].invoiceStatus, 'paid');
    assert.equal(inv.bundles[0].netAmount, bundle.netAmount);
});

test('fatura pendente: parcela 3x sem cashOut no vencimento do mês', () => {
    const data = {
        userProfile: { id: 'u1', currency: 'BRL' },
        userAccounts: [card('picpay', { name: 'PicPay' })],
        userExpenses: [
            {
                id: 'a',
                amount: 40,
                date: '2026-11-12',
                isPaid: false,
                accountId: 'picpay',
                installmentCount: 1,
                cashOutConfirmedPeriods: JSON.stringify(['2026-12-10'])
            },
            {
                id: 'b',
                amount: 150,
                date: '2026-11-15',
                isPaid: false,
                accountId: 'picpay',
                installmentCount: 3
            }
        ]
    };
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const bundles = bundlesForMonth(data, 'month-12', 2026, now);
    assert.equal(bundles[0].summary.isPaid, false);
    const inv = buildFinanceInvoicesReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        throughDay: 20,
        now
    });
    assert.equal(inv.bundles[0].invoiceStatus, 'pending');
    assert.equal(inv.bundles[0].lineSettlementOnInvoice.mixed, true);
});

test('assinatura: confirmação no vencimento da fatura (competência dez)', () => {
    const data = {
        userProfile: { id: 'u1', currency: 'BRL' },
        userAccounts: [card('visa', { dueDay: 7, closeDay: 1 })],
        userExpenses: [
            {
                id: 'sub',
                amount: 21.9,
                date: '2026-11-26',
                isPaid: false,
                accountId: 'visa',
                installmentCount: 1,
                category: 'Assinaturas',
                subcategory: 'Streaming',
                cashOutConfirmedPeriods: JSON.stringify(['2026-12-07'])
            }
        ]
    };
    const bundles = bundlesForMonth(data, 'month-12', 2026);
    assert.equal(bundles[0].summary.isPaid, true);
});

test('parcela na virada do ano: jan/2027 confirmada, fatura jan paga', () => {
    const data = {
        userProfile: { id: 'u1', currency: 'BRL' },
        userAccounts: [card('nubank', { closeDay: 1, dueDay: 10 })],
        userExpenses: [
            {
                id: 'parcel-shop',
                amount: 600,
                date: '2026-11-05',
                isPaid: false,
                accountId: 'nubank',
                installmentCount: 3,
                cashOutConfirmedPeriods: JSON.stringify(['2027-01-10'])
            }
        ]
    };
    const now = new Date(2027, 0, 15, 12, 0, 0, 0);
    const bundles = bundlesForMonth(data, 'month-1', 2027, now);
    assert.equal(bundles.length, 1);
    assert.equal(bundles[0].summary.isPaid, true);
});

test('rateio aceito: líquidos do bundle inalterados, só status', () => {
    const data = {
        userProfile: { id: 'u1', currency: 'BRL' },
        userAccounts: [bank('bank-1'), card('cc', { name: 'Visa', linkedAccountId: 'bank-1' })],
        userExpenses: [
            {
                id: 'meal',
                amount: 100,
                date: '2026-11-12',
                isPaid: false,
                accountId: 'cc',
                installmentCount: 1,
                cashOutConfirmedPeriods: JSON.stringify(['2026-12-10'])
            }
        ],
        userGains: [],
        userCategories: { expenses: [], gains: [] },
        expenseSplitRequests: {
            outgoing: [
                {
                    id: 'sr-meal',
                    status: 'ACCEPTED',
                    splitScope: 'FULL_EXPENSE',
                    sourceExpenseId: 'meal',
                    amount: 40
                }
            ],
            incoming: []
        },
        cofrinhoBuckets: [],
        cofrinhoApplications: [],
        cofrinhoMonthlyBalances: []
    };
    const pres = buildFinanceCanonicalPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        throughDay: 20,
        now: NOW
    });
    const bundles = bundlesForMonth(data, 'month-12', 2026);
    assert.equal(bundles[0].summary.isPaid, true);
    const bundle = pres.outflows.buckets.invoices.bundles[0];
    assert.equal(bundle.payment.isPaid, true);
    assert.equal(bundle.netAmount, '60.00');
});