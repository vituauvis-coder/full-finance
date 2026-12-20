import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    buildFinanceCanonicalPresentation,
    buildFinanceInvoicesReadPresentation,
    buildFinanceWalletReadPresentation
} from '../../../../platform/dist/finance-canonical/index.mjs';

const NOW = new Date(2026, 11, 20, 12, 0, 0, 0);

function empty(overrides = {}) {
    return {
        userProfile: { id: 'u1', name: 'Titular', currency: 'BRL', financePreferences: {} },
        userAccounts: [],
        userExpenses: [],
        userGains: [],
        userCategories: { expenses: [], gains: [] },
        expenseSplitRequests: { outgoing: [], incoming: [] },
        cofrinhoBuckets: [],
        cofrinhoApplications: [],
        cofrinhoMonthlyBalances: [],
        ...overrides
    };
}

function bank(id, extra = {}) {
    return {
        id,
        name: extra.name ?? 'Banco',
        type: 'conta_corrente',
        balance: extra.balance ?? 0,
        initialBalance: extra.initialBalance ?? extra.balance ?? 0,
        isPrimaryCash: extra.isPrimaryCash ?? true,
        holderUserId: extra.holderUserId ?? 'u1',
        walletFunctions: extra.walletFunctions ?? ['corrente'],
        ...extra
    };
}

function invoices(data, period = 'month-12', civilYear = 2026, throughDay = 20, now = NOW) {
    return buildFinanceInvoicesReadPresentation(data, { period, civilYear, throughDay, now });
}

function presentation(data, period = 'month-12', civilYear = 2026, throughDay = 20, now = NOW) {
    return buildFinanceCanonicalPresentation(data, { period, civilYear, throughDay, now });
}

function wallet(data, period = 'month-12', civilYear = 2026, throughDay = 20, now = NOW) {
    return buildFinanceWalletReadPresentation(data, { period, civilYear, throughDay, now });
}

test('invoices read: bundle pendente, parcial e pago com KPI alinhado à carteira', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1', { name: 'Banco' }),
            {
                id: 'cc-1',
                name: 'Visa',
                type: 'cartao_credito',
                linkedAccountId: 'bank-1',
                limit: 5000,
                closeDay: 3,
                dueDay: 10
            }
        ],
        userExpenses: [
            {
                id: 'paid',
                amount: 100,
                date: '2026-11-12',
                isPaid: true,
                accountId: 'cc-1',
                installmentCount: 1
            },
            {
                id: 'pend',
                amount: 50,
                date: '2026-11-15',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 1
            }
        ]
    });
    const built = invoices(data);
    assert.equal(built.meta.version, 1);
    assert.equal(built.meta.competenceMonthKey, '2026-12');
    assert.equal(built.bundles.length, 1);
    assert.equal(built.bundles[0].aggregateStatus, 'partial');
    assert.equal(built.bundles[0].grossAmount, '150.00');
    assert.equal(built.bundles[0].payment.status, 'paid');

    const w = wallet(data);
    assert.equal(built.summaryStats.monthInvoices, w.summaryStats.monthInvoices);
    assert.equal(built.summaryStats.monthInvoices, '50.00');
    assert.equal(built.bundles[0].invoiceAmountInPeriod, '50.00');
    assert.equal(built.bundles[0].availableCredit, '4950.00');
});

test('invoices read: parcela 6x expõe índice no mês e cronograma futuro', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1'),
            {
                id: 'cc-2',
                name: 'Master',
                type: 'cartao_credito',
                linkedAccountId: 'bank-1',
                limit: 3000,
                closeDay: 8,
                dueDay: 15
            }
        ],
        userExpenses: [
            {
                id: 'inst-6',
                amount: 600,
                date: '2026-10-12',
                isPaid: false,
                accountId: 'cc-2',
                installmentCount: 6,
                description: 'Eletrônicos'
            }
        ]
    });
    const dec = invoices(data);
    const purchase = dec.purchases.find((p) => p.baseExpenseId === 'inst-6');
    assert.ok(purchase);
    assert.equal(purchase.amount, '100.00');
    assert.equal(purchase.installmentIndexInPeriod, 2);
    assert.equal(purchase.installments.length, 6);
    assert.equal(purchase.installments[2].amount, '100.00');
    assert.equal(purchase.installments[5].payment.status, 'pending');

    const jan = invoices(data, 'month-1', 2027, 31, new Date(2027, 0, 15, 12, 0, 0, 0));
    const janPurchase = jan.purchases.find((p) => p.baseExpenseId === 'inst-6');
    assert.equal(janPurchase?.installmentIndexInPeriod, 3);
    assert.equal(jan.bundles[0]?.grossAmount, '100.00');
});

test('invoices read: assinatura no cartão marca subscriptionOnCard e parcela efetiva 1', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1'),
            {
                id: 'cc-1',
                name: 'Inter',
                type: 'cartao_credito',
                linkedAccountId: 'bank-1',
                limit: 1000,
                closeDay: 1,
                dueDay: 7
            }
        ],
        userExpenses: [
            {
                id: 'sub',
                amount: 10,
                date: '2026-11-26',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 12,
                category: 'Assinaturas',
                description: 'Streaming'
            }
        ]
    });
    const built = invoices(data);
    const purchase = built.purchases[0];
    assert.equal(purchase.subscriptionOnCard, true);
    assert.equal(purchase.installmentCountEffective, 1);
    assert.equal(purchase.installments.length, 0);
});

test('invoices read: paridade bundles e linhas com presentation v2 (dez/2026)', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1', { name: 'Banco', balance: 1000 }),
            {
                id: 'cc-1',
                name: 'Visa',
                type: 'cartao_credito',
                linkedAccountId: 'bank-1',
                limit: 5000,
                closeDay: 3,
                dueDay: 10
            }
        ],
        userGains: [
            { id: 'g1', amount: 1000, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-1' }
        ],
        userExpenses: [
            {
                id: 'pend-inv',
                amount: 80,
                date: '2026-11-12',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 1
            }
        ]
    });
    const inv = invoices(data);
    const pres = presentation(data);
    const presBundles = pres.outflows.buckets.invoices.bundles;
    assert.equal(inv.bundles.length, presBundles.length);
    assert.equal(inv.bundles[0].grossAmount, presBundles[0].grossAmount);
    assert.equal(inv.bundles[0].netAmount, presBundles[0].netAmount);
    assert.equal(inv.bundles[0].payment.status, presBundles[0].payment.status);
    assert.equal(inv.bucket.amount, pres.outflows.buckets.invoices.amount);
    assert.deepEqual(
        inv.purchases.map((p) => p.id).sort(),
        pres.outflows.buckets.invoices.lines.map((l) => l.id).sort()
    );
});

test('invoices read: rateio reflete sharing gross/net na compra', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1'),
            {
                id: 'cc-1',
                name: 'Visa',
                type: 'cartao_credito',
                linkedAccountId: 'bank-1',
                limit: 2000,
                closeDay: 3,
                dueDay: 10
            }
        ],
        userExpenses: [
            {
                id: 'split-meal',
                amount: 100,
                date: '2026-11-20',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 1,
                description: 'Jantar'
            }
        ],
        expenseSplitRequests: {
            outgoing: [
                {
                    id: 'sr-1',
                    status: 'ACCEPTED',
                    splitScope: 'FULL_EXPENSE',
                    sourceExpenseId: 'split-meal',
                    amount: 40
                }
            ],
            incoming: []
        }
    });
    const built = invoices(data);
    const purchase = built.purchases[0];
    assert.ok(purchase.sharing);
    assert.equal(purchase.sharing.grossAmount, '100.00');
    assert.equal(purchase.sharing.netAmount, '60.00');
    assert.equal(purchase.amount, '60.00');
    assert.equal(built.bundles[0].netAmount, '60.00');
    assert.equal(built.bundles[0].grossAmount, '100.00');
});