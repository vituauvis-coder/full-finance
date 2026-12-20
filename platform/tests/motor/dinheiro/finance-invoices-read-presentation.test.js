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

test('invoices read: à vista no cartão e KPI alinhado à carteira', () => {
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
    assert.equal(built.meta.competenceMonthKey, '2026-12');
    assert.equal(built.bundles[0].grossAmount, '150.00');
    assert.equal(built.purchases.length, 2);
    assert.equal(built.purchases.every((p) => p.installmentCountEffective === 1), true);
    const w = wallet(data);
    assert.equal(built.summaryStats.monthInvoices, w.summaryStats.monthInvoices);
    assert.equal(built.summaryStats.monthInvoices, '50.00');
    assert.equal(built.bundles[0].invoiceAmountInPeriod, '50.00');
});

test('invoices read: bruto ≠ aberto e rateio não caracterizam pagamento parcial', () => {
    const rateio = empty({
        userAccounts: [
            bank('bank-1'),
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
    const mix = invoices(rateio, 'month-12', 2026, 20, new Date(2026, 11, 5, 12, 0, 0, 0));
    assert.equal(parseFloat(mix.bundles[0].grossAmount) > parseFloat(mix.bundles[0].invoiceAmountInPeriod), true);
    assert.notEqual(mix.bundles[0].aggregateStatus, 'partial');

    const splitData = empty({
        userAccounts: rateio.userAccounts,
        userExpenses: [
            {
                id: 'split-meal',
                amount: 100,
                date: '2026-11-20',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 1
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
    const split = invoices(splitData, 'month-12', 2026, 20, new Date(2026, 11, 5, 12, 0, 0, 0));
    assert.equal(split.bundles[0].grossAmount, '100.00');
    assert.equal(split.bundles[0].netAmount, '60.00');
    assert.notEqual(split.bundles[0].aggregateStatus, 'partial');
});

test('invoices read: cabeçalho pendente com linhas mistas em invoicePayment (sem partial no status)', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1'),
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
                id: 'c1',
                amount: 100,
                date: '2026-11-12',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 1,
                cashOutConfirmedPeriods: JSON.stringify(['2026-12-10'])
            },
            {
                id: 'c2',
                amount: 50,
                date: '2026-11-15',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 1
            }
        ]
    });
    const nowBeforeDue = new Date(2026, 11, 5, 12, 0, 0, 0);
    const built = invoices(data, 'month-12', 2026, 5, nowBeforeDue);
    const paid = built.purchases.filter((p) => p.invoicePayment.isPaid).length;
    const pend = built.purchases.filter((p) => !p.invoicePayment.isPaid).length;
    assert.ok(paid > 0 && pend > 0);
    assert.equal(built.bundles[0].invoiceStatus, 'pending');
    assert.equal(built.bundles[0].aggregateStatus, 'pending');
    assert.equal(built.bundles[0].lineSettlementOnInvoice.mixed, true);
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
    assert.equal(purchase.amounts.billedNet, '100.00');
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
    assert.equal(purchase.amounts.billedNet, '60.00');
    assert.equal(purchase.amounts.purchaseTotal, '100.00');
    assert.equal(built.bundles[0].netAmount, '60.00');
    assert.equal(built.bundles[0].grossAmount, '100.00');
});

test('invoices read: onListPayment vs onInvoice — cabeçalho pendente antes do vencimento com linhas mistas', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1'),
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
                id: 'c1',
                amount: 100,
                date: '2026-11-12',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 1,
                cashOutConfirmedPeriods: JSON.stringify(['2026-12-10'])
            },
            {
                id: 'c2',
                amount: 150,
                date: '2026-11-15',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 3
            }
        ]
    });
    const nowBeforeDue = new Date(2026, 11, 5, 12, 0, 0, 0);
    const built = invoices(data, 'month-12', 2026, 5, nowBeforeDue);
    assert.equal(built.bundles[0].invoiceStatus, 'pending');
    assert.ok(built.bucket.onListPayment.paid.count >= 1);
    assert.ok(built.bucket.onInvoice.pending.count > 0);
    assert.equal(built.bucket.amountFromRoundedLines, built.bucket.amount);
});

test('invoices read: compra 3x — primeira, última parcela e arredondamento half-up', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1'),
            {
                id: 'cc-1',
                name: 'Visa',
                type: 'cartao_credito',
                linkedAccountId: 'bank-1',
                limit: 3000,
                closeDay: 1,
                dueDay: 7
            }
        ],
        userExpenses: [
            {
                id: 'skin',
                amount: 100,
                date: '2026-10-05',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 3
            }
        ]
    });
    const nov = invoices(data, 'month-11', 2026, 30, new Date(2026, 10, 15, 12, 0, 0, 0));
    const dec = invoices(data, 'month-12', 2026, 20, NOW);
    const jan = invoices(data, 'month-1', 2027, 31, new Date(2027, 0, 15, 12, 0, 0, 0));
    assert.equal(nov.purchases[0].installmentIndexInPeriod, 1);
    assert.equal(dec.purchases[0].installmentIndexInPeriod, 2);
    assert.equal(jan.purchases[0].installmentIndexInPeriod, 3);
    const sumInst = dec.purchases[0].installments.reduce((s, r) => s + parseFloat(r.amount), 0);
    assert.ok(Math.abs(sumInst - 100) <= 0.02, `soma parcelas=${sumInst}`);
    assert.equal(dec.purchases[0].installments[0].index, 1);
    assert.equal(dec.purchases[0].installments[2].index, 3);
});

test('invoices read: compra próxima ao fechamento mantém competência no vencimento civil', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1'),
            {
                id: 'inter',
                name: 'Inter',
                type: 'cartao_credito',
                linkedAccountId: 'bank-1',
                limit: 2000,
                closeDay: 1,
                dueDay: 7
            }
        ],
        userExpenses: [
            {
                id: 'skin',
                amount: 237.19,
                installmentCount: 3,
                date: '2026-11-20',
                accountId: 'inter',
                description: 'Skin care'
            },
            {
                id: 'nov-sub',
                description: 'Assinatura',
                category: 'Assinaturas',
                amount: 10,
                installmentCount: 1,
                recurrenceGroupId: 'sub',
                date: '2026-11-26T15:00:00.000Z',
                accountId: 'inter'
            }
        ]
    });
    const built = invoices(data);
    assert.equal(built.bundles.length, 1);
    assert.equal(built.bundles[0].billing.closeDay, 1);
    assert.equal(built.bundles[0].billing.dueDay, 7);
    assert.ok(built.bundles[0].dates.due?.endsWith('-07') || built.bundles[0].dates.dueDataAvailable === false);
    assert.equal(built.purchases.length, 2);
});

test('invoices read: fatura paga (sem aberto) vs pendente em cartões distintos', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1'),
            {
                id: 'cc-1',
                name: 'Visa',
                type: 'cartao_credito',
                linkedAccountId: 'bank-1',
                limit: 5000,
                closeDay: 3,
                dueDay: 10
            },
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
                id: 'paid-inv',
                amount: 100,
                date: '2026-11-12',
                isPaid: true,
                accountId: 'cc-1',
                installmentCount: 1
            },
            {
                id: 'pend-inv',
                amount: 80,
                date: '2026-11-12',
                isPaid: false,
                accountId: 'cc-2',
                installmentCount: 1
            }
        ]
    });
    const built = invoices(data);
    const visa = built.bundles.find((b) => b.accountId === 'cc-1');
    const master = built.bundles.find((b) => b.accountId === 'cc-2');
    assert.equal(parseFloat(visa.invoiceAmountInPeriod), 0);
    assert.equal(parseFloat(master.invoiceAmountInPeriod), 80);
    assert.equal(built.summaryStats.monthInvoices, '80.00');
});

test('invoices read: estorno na renda não duplica saída na fatura', () => {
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
                id: 'lunch',
                amount: 80,
                date: '2026-11-18',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 1,
                description: 'Almoço'
            }
        ],
        userGains: [
            {
                id: 'g-est',
                amount: 30,
                date: '2026-12-08',
                isPaid: true,
                category: 'Reembolsos',
                relatedExpenseId: 'lunch',
                description: 'Estorno parcial almoço',
                accountId: 'bank-1'
            }
        ]
    });
    const built = invoices(data);
    assert.equal(built.purchases.length, 1);
    assert.equal(built.purchases[0].amounts.billedNet, '80.00');
    assert.equal(built.purchases[0].amounts.billedGross, '80.00');
    assert.equal(built.purchases.some((p) => p.id === 'g-est'), false);
    assert.equal(data.userGains.length, 1);
});

test('invoices read: rateio pendente, recusado e parcela específica', () => {
    const pending = empty({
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
                id: 'exp-x',
                amount: 80,
                date: '2026-11-20',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 1
            }
        ],
        expenseSplitRequests: {
            outgoing: [
                {
                    id: 'split-p',
                    status: 'PENDING',
                    splitScope: 'FULL_EXPENSE',
                    sourceExpenseId: 'exp-x',
                    amount: 40
                }
            ],
            incoming: []
        }
    });
    assert.equal(invoices(pending).purchases[0].amounts.billedNet, '80.00');
    assert.equal(invoices(pending).purchases[0].sharing, null);

    const rejected = empty({
        ...pending,
        expenseSplitRequests: {
            outgoing: [
                {
                    id: 'split-r',
                    status: 'REJECTED',
                    splitScope: 'FULL_EXPENSE',
                    sourceExpenseId: 'exp-x',
                    amount: 40
                }
            ],
            incoming: []
        }
    });
    assert.equal(invoices(rejected).purchases[0].amounts.billedNet, '80.00');

    const instSplit = empty({
        userAccounts: pending.userAccounts,
        userExpenses: [
            {
                id: 'e1',
                amount: 240,
                date: '2026-10-05',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 3
            }
        ],
        expenseSplitRequests: {
            outgoing: [
                {
                    id: 'sp-inst',
                    status: 'ACCEPTED',
                    splitScope: 'INSTALLMENT',
                    sourceExpenseId: 'e1',
                    targetPeriodKey: '2026-12',
                    amount: 20
                }
            ],
            incoming: []
        }
    });
    const dec = invoices(instSplit);
    const line = dec.purchases.find((p) => p.baseExpenseId === 'e1');
    assert.ok(line);
    assert.equal(line.amounts.billedGross, '80.00');
    assert.ok(parseFloat(line.amounts.billedNet) < 80);
});

test('invoices read: assinatura — cardInvoiceDue na competência vs próximo ciclo', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1'),
            {
                id: 'inter',
                name: 'Inter',
                type: 'cartao_credito',
                linkedAccountId: 'bank-1',
                limit: 2000,
                closeDay: 1,
                dueDay: 7
            }
        ],
        userExpenses: [
            {
                id: 'amazon',
                amount: 21.9,
                date: '2026-11-28',
                isPaid: false,
                accountId: 'inter',
                installmentCount: 1,
                category: 'Assinaturas',
                description: 'Amazon Music'
            },
            {
                id: 'disney',
                amount: 27.9,
                date: '2026-12-26',
                isPaid: false,
                accountId: 'inter',
                installmentCount: 1,
                category: 'Assinaturas',
                description: 'DisneyPlus'
            }
        ]
    });
    const dec = invoices(data, 'month-12', 2026, 20, NOW);
    const amz = dec.purchases.find((p) => p.baseExpenseId === 'amazon');
    assert.ok(amz?.subscriptionOnCard);
    assert.equal(amz.dates.cardInvoiceDueInCompetence?.slice(0, 7), '2026-12');
    assert.equal(amz.amounts.purchaseTotal, '21.90');
    assert.equal(amz.dates.cardInvoiceDueInCompetence, amz.dates.periodParcelDue);
    const jan = invoices(data, 'month-1', 2027, 31, new Date(2027, 0, 15, 12, 0, 0, 0));
    const dis = jan.purchases.find((p) => p.baseExpenseId === 'disney');
    assert.ok(dis);
    assert.equal(dis.dates.cardInvoiceDueInCompetence?.slice(0, 7), '2027-01');
});

test('invoices read: competência futura vazia e virada de ano', () => {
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
                id: 'future',
                amount: 90,
                date: '2027-02-10',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 1
            }
        ]
    });
    const dec = invoices(data, 'month-12', 2026, 20, NOW);
    assert.equal(dec.bundles.length, 0);
    assert.equal(dec.purchases.length, 0);
    assert.equal(dec.meta.competenceMonthKey, '2026-12');

    const jan = invoices(
        empty({
            userAccounts: data.userAccounts,
            userExpenses: [
                {
                    id: 'inst-6',
                    amount: 600,
                    date: '2026-10-12',
                    isPaid: false,
                    accountId: 'cc-1',
                    installmentCount: 6
                }
            ]
        }),
        'month-1',
        2027,
        31,
        new Date(2027, 0, 15, 12, 0, 0, 0)
    );
    assert.equal(jan.meta.competenceMonthKey, '2027-01');
    assert.equal(jan.meta.civilYear, 2027);
    assert.equal(jan.bundles[0].grossAmount, '100.00');
});

test('invoices read: isolamento por titular no payload', () => {
    const millena = empty({
        userProfile: { id: 'u1', name: 'A', currency: 'BRL' },
        userAccounts: [
            bank('bank-1', { holderUserId: 'u1' }),
            {
                id: 'cc-1',
                name: 'Visa',
                type: 'cartao_credito',
                linkedAccountId: 'bank-1',
                limit: 1000,
                closeDay: 3,
                dueDay: 10
            }
        ],
        userExpenses: [
            {
                id: 'e1',
                amount: 40,
                date: '2026-11-12',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 1
            }
        ]
    });
    const outsider = empty({
        userProfile: { id: 'u3', name: 'Outsider', currency: 'BRL' },
        userAccounts: [
            bank('bank-3', { holderUserId: 'u3', balance: 50 }),
            {
                id: 'cc-3',
                name: 'Out',
                type: 'cartao_credito',
                linkedAccountId: 'bank-3',
                limit: 500,
                closeDay: 3,
                dueDay: 10
            }
        ],
        userExpenses: [
            {
                id: 'e3',
                amount: 25,
                date: '2026-11-12',
                isPaid: false,
                accountId: 'cc-3',
                installmentCount: 1
            }
        ]
    });
    const a = invoices(millena);
    const o = invoices(outsider);
    assert.equal(a.bundles[0].accountId, 'cc-1');
    assert.equal(o.bundles[0].accountId, 'cc-3');
    assert.notEqual(a.summaryStats.monthInvoices, o.summaryStats.monthInvoices);
});

test('invoices read: v2 presentation inalterado — checksum bundles Nov/Dez/Jan', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1', { balance: 1000 }),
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
    for (const spec of [
        { period: 'month-11', civilYear: 2026, throughDay: 30 },
        { period: 'month-12', civilYear: 2026, throughDay: 20 },
        { period: 'month-1', civilYear: 2027, throughDay: 31, now: new Date(2027, 0, 15, 12, 0, 0, 0) }
    ]) {
        const now = spec.now ?? NOW;
        const inv = invoices(data, spec.period, spec.civilYear, spec.throughDay, now);
        const pres = presentation(data, spec.period, spec.civilYear, spec.throughDay, now);
        assert.deepEqual(
            inv.bundles.map((b) => ({
                id: b.id,
                gross: b.grossAmount,
                net: b.netAmount,
                pay: b.payment.status
            })),
            pres.outflows.buckets.invoices.bundles.map((b) => ({
                id: b.id,
                gross: b.grossAmount,
                net: b.netAmount,
                pay: b.payment.status
            }))
        );
    }
});