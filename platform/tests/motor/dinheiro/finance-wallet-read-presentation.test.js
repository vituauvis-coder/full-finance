import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    buildFinanceCanonicalPresentation,
    buildFinanceWalletReadPresentation,
    serializeWalletReadFacet
} from '../../../../platform/dist/finance-canonical/index.mjs';

/** Meio do mês: `YYYY-MM-01` em UTC vira dia anterior em America/Recife. */
const NOW = new Date(2026, 11, 20, 12, 0, 0, 0);
const PERIODS = [
    { period: 'month-11', civilYear: 2026, throughDay: 30, monthIndex: 10 },
    { period: 'month-12', civilYear: 2026, throughDay: 20, monthIndex: 11 },
    { period: 'month-1', civilYear: 2027, throughDay: 31, monthIndex: 0 }
];

function empty(overrides = {}) {
    return {
        userProfile: { id: 'u1', name: 'Titular A', currency: 'BRL', financePreferences: {} },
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

function wallet(data, period = 'month-12', civilYear = 2026, throughDay = 20, now = NOW) {
    return buildFinanceWalletReadPresentation(data, { period, civilYear, throughDay, now });
}

function presentation(data, period = 'month-12', civilYear = 2026, throughDay = 20, now = NOW) {
    return buildFinanceCanonicalPresentation(data, { period, civilYear, throughDay, now });
}

function groupById(built, id) {
    return built.groups.find((g) => g.id === id);
}

function facet(group, kind, cardId) {
    return group.facets.find((f) => f.kind === kind && (cardId == null || f.cardId === cardId || f.accountId === cardId));
}

test('wallet read: meta, throughDay e totais monetários exactos no caixa principal', () => {
    const data = empty({
        userAccounts: [bank('bank-1', { name: 'Banco', balance: 1000 })],
        userGains: [
            { id: 'g1', amount: 1000, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-1' }
        ],
        userExpenses: [
            {
                id: 'e1',
                amount: 120.5,
                date: '2026-12-12',
                isPaid: true,
                accountId: 'bank-1',
                isFixed: true,
                installmentCount: 1
            }
        ]
    });
    const built = wallet(data);
    assert.equal(built.meta.version, 1);
    assert.equal(built.meta.period, 'month-12');
    assert.equal(built.meta.civilMonth, 12);
    assert.equal(built.meta.throughDay, 20);
    assert.equal(built.availableCash.total.amount, '879.50');
    assert.equal(built.accountBalance.total.amount, '879.50');
    assert.equal(groupById(built, 'bank-1').displayCash, '879.50');
    assert.equal(built.summaryStats.monthInvoices, '0.00');
    assert.equal(built.summaryStats.limitTotal, '0.00');
    assert.equal(built.summaryStats.purchasingPower, '0.00');
    assert.equal(built.summaryStats.creditCardCount, 0);
});

test('wallet read: benefícios VA/VR ficam nas facets e o saldo persistido não entra no caixa', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1', { name: 'Banco', balance: 1000 }),
            {
                id: 'ben-1',
                name: 'Caju',
                type: 'alimentacao',
                balance: 400,
                initialBalance: 400,
                holderUserId: 'u1'
            },
            { id: 'va-1', name: 'VA', type: 'vale_alimentacao', linkedAccountId: 'ben-1', holderUserId: 'u1' },
            { id: 'vr-1', name: 'VR', type: 'vale_refeicao', linkedAccountId: 'ben-1', holderUserId: 'u1' }
        ],
        userGains: [
            { id: 'g1', amount: 1000, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-1' }
        ],
        userExpenses: [
            { id: 'e-va', amount: 50, date: '2026-12-12', isPaid: true, accountId: 'va-1', installmentCount: 1 },
            { id: 'e-vr', amount: 30, date: '2026-12-13', isPaid: true, accountId: 'vr-1', installmentCount: 1 }
        ]
    });
    const built = wallet(data);
    const benefit = groupById(built, 'ben-1');
    assert.ok(benefit);
    assert.equal(benefit.displayCash, '0.00');
    assert.equal(facet(benefit, 'balance').amount, '0.00');
    assert.notEqual(facet(benefit, 'balance').amount, '400.00');
    assert.equal(facet(benefit, 'food', 'va-1').spend, '50.00');
    assert.equal(facet(benefit, 'meal', 'vr-1').spend, '30.00');
    assert.equal(built.availableCash.total.amount, '920.00');
    assert.notEqual(built.availableCash.total.amount, '1320.00');
    assert.notEqual(built.availableCash.total.amount, '400.00');
    const cashIds = built.availableCash.byAccount.map((r) => r.accountId);
    assert.ok(cashIds.includes('ben-1'));
    assert.equal(built.availableCash.byAccount.find((r) => r.accountId === 'ben-1').amount, '0.00');
});

test('wallet read: benefício com entrada no mês continua fora do caixa, sem olhar o nome', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1', { name: 'Banco', balance: 1000 }),
            {
                id: 'ben-1',
                name: 'Instituicao beneficio',
                type: 'alimentacao',
                balance: 400,
                initialBalance: 400,
                holderUserId: 'u1'
            },
            { id: 'va-1', name: 'VA', type: 'vale_alimentacao', linkedAccountId: 'ben-1', holderUserId: 'u1' },
            bank('bank-2', { name: 'Digital', balance: 250, isPrimaryCash: false })
        ],
        userGains: [
            { id: 'g1', amount: 1000, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-1' },
            { id: 'g-ben', amount: 400, date: '2026-12-10', isPaid: true, category: 'VR', accountId: 'ben-1' },
            { id: 'g-sec', amount: 250, date: '2026-12-11', isPaid: true, category: 'PIX', accountId: 'bank-2' }
        ]
    });
    const built = wallet(data);
    const benefit = groupById(built, 'ben-1');
    assert.ok(benefit);
    assert.equal(benefit.displayCash, '0.00');
    assert.equal(facet(benefit, 'balance').amount, '0.00');
    assert.notEqual(benefit.displayCash, '400.00');
    assert.equal(built.availableCash.byAccount.find((r) => r.accountId === 'ben-1').amount, '0.00');
    assert.equal(groupById(built, 'bank-2').displayCash, '250.00');
    const pres = presentation(data);
    assert.equal(groupById(built, 'bank-1').displayCash, pres.availableCash.byAccount.find((r) => r.accountId === 'bank-1').amount);
    assert.equal(built.accountBalance.total.amount, pres.accountBalance.total.amount);
    assert.equal(built.availableCash.total.amount, pres.availableCash.total.amount);
    assert.equal(
        built.availableCash.byAccount.find((r) => r.accountId === 'bank-2').amount,
        pres.availableCash.byAccount.find((r) => r.accountId === 'bank-2').amount
    );
});

test('wallet read: conta corrente secundária com crédito VR no mês continua no caixa', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1', { name: 'Banco', balance: 1000 }),
            bank('bank-aux', {
                name: 'Carteira auxiliar',
                balance: 400,
                isPrimaryCash: false,
                walletFunctions: ['bank']
            }),
            {
                id: 'ben-1',
                name: 'Instituicao beneficio',
                type: 'alimentacao',
                balance: 400,
                initialBalance: 400,
                holderUserId: 'u1'
            }
        ],
        userGains: [
            { id: 'g1', amount: 1000, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-1' },
            {
                id: 'g-aux',
                amount: 400,
                date: { seconds: 1796126400 },
                isPaid: true,
                category: 'VR',
                accountId: 'bank-aux'
            },
            {
                id: 'g-ben',
                amount: 400,
                date: { seconds: 1796126400 },
                isPaid: true,
                category: 'VR',
                accountId: 'ben-1'
            }
        ]
    });
    const built = wallet(data);
    assert.equal(groupById(built, 'bank-aux').displayCash, '400.00');
    assert.equal(groupById(built, 'ben-1').displayCash, '0.00');
    assert.notEqual(groupById(built, 'bank-aux').displayCash, '0.00');
    const pres = presentation(data);
    assert.equal(
        groupById(built, 'bank-aux').displayCash,
        pres.availableCash.byAccount.find((r) => r.accountId === 'bank-aux').amount
    );
    assert.equal(built.availableCash.total.amount, pres.availableCash.total.amount);
    assert.equal(built.accountBalance.total.amount, pres.accountBalance.total.amount);
});

test('wallet read: investimento persistido não duplica no caixa disponível', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1', { name: 'Banco', balance: 1000 }),
            { id: 'inv-1', name: 'CDB', type: 'investimento', balance: 5000, initialBalance: 5000, holderUserId: 'u1' }
        ],
        userGains: [
            { id: 'g1', amount: 1000, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-1' }
        ]
    });
    const built = wallet(data);
    const inv = groupById(built, 'inv-1');
    assert.ok(inv);
    assert.equal(inv.displayCash, '0.00');
    assert.equal(facet(inv, 'investment').kind, 'investment');
    assert.equal(facet(inv, 'investment').amount, '0.00');
    assert.equal(built.availableCash.total.amount, '1000.00');
    assert.notEqual(built.availableCash.total.amount, '6000.00');
    assert.equal(built.availableCash.byAccount.find((r) => r.accountId === 'inv-1').amount, '0.00');
});

test('wallet read: cofrinho e Pool reservam 200 uma vez, sem somar no caixa', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1', { name: 'Banco', balance: 1000, walletFunctions: ['corrente', 'cofrinho'] }),
            {
                id: 'pig-1',
                name: 'Cofrinho Banco',
                type: 'cofrinho',
                linkedAccountId: 'bank-1',
                balance: 200,
                initialBalance: 200,
                holderUserId: 'u1'
            }
        ],
        userGains: [
            { id: 'g1', amount: 1000, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-1' }
        ],
        userExpenses: [
            {
                id: 'e-pool',
                amount: 200,
                date: '2026-12-12',
                isPaid: true,
                accountId: 'bank-1',
                category: 'Cofrinhos',
                subcategory: 'Pool',
                isCofrinho: true,
                installmentCount: 1
            }
        ],
        cofrinhoBuckets: [{ id: 'b1', name: 'Pool', kind: 'reserva' }],
        cofrinhoApplications: [
            {
                id: 'a1',
                bucketId: 'b1',
                amount: 200,
                accountId: 'bank-1',
                referenceMonth: '2026-12-01',
                status: 'posted'
            }
        ],
        cofrinhoMonthlyBalances: [
            {
                bucketId: 'b1',
                accountId: 'bank-1',
                referenceMonth: '2026-12-01',
                principalAmount: 200,
                balanceWithYield: 200
            }
        ]
    });
    const built = wallet(data);
    const cof = facet(groupById(built, 'bank-1'), 'cofrinho');
    assert.ok(cof);
    assert.equal(cof.balance, '200.00');
    assert.equal(cof.monthApplied, '200.00');
    assert.equal(cof.accumulated, '200.00');
    assert.equal(cof.withdrawn, '0.00');
    assert.equal(cof.net, '200.00');
    assert.equal(built.availableCash.total.amount, '800.00');
    assert.equal(
        (parseFloat(built.availableCash.total.amount) + parseFloat(cof.net)).toFixed(2),
        '1000.00'
    );
    assert.notEqual(built.availableCash.total.amount, '1000.00');
    assert.notEqual(built.availableCash.total.amount, '600.00');
    assert.notEqual(cof.net, '400.00');
});

test('wallet read: limite total, utilizado (fatura pendente) e disponível', () => {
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
                id: 'pend-inv',
                amount: 80,
                date: '2026-11-12',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 1
            }
        ]
    });
    const built = wallet(data);
    const credit = facet(groupById(built, 'bank-1'), 'credit', 'cc-1');
    assert.equal(credit.limit, '5000.00');
    assert.equal(credit.invoice, '80.00');
    assert.equal(built.summaryStats.limitTotal, '5000.00');
    assert.equal(built.summaryStats.monthInvoices, '80.00');
    assert.equal(built.summaryStats.purchasingPower, '4920.00');
    assert.equal(built.summaryStats.limitUsagePct, 1.6);
    assert.equal(built.summaryStats.creditCardCount, 1);
    assert.equal(built.availableCash.total.amount, '-80.00');
});

test('wallet read: fatura paga, pendente e parcela no mês civil', () => {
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
        userGains: [
            { id: 'g1', amount: 1000, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-1' }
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
                accountId: 'cc-1',
                installmentCount: 1
            },
            {
                id: 'inst-6',
                amount: 600,
                date: '2026-10-12',
                isPaid: false,
                accountId: 'cc-2',
                installmentCount: 6
            }
        ]
    });
    const built = wallet(data);
    const g = groupById(built, 'bank-1');
    assert.equal(facet(g, 'credit', 'cc-1').invoice, '80.00');
    assert.equal(facet(g, 'credit', 'cc-2').invoice, '100.00');
    assert.equal(built.summaryStats.monthInvoices, '180.00');
    assert.equal(built.summaryStats.limitTotal, '8000.00');
    assert.equal(built.summaryStats.purchasingPower, '7820.00');
    assert.equal(built.availableCash.total.amount, '820.00');

    const paidOnly = wallet(
        empty({
            userAccounts: data.userAccounts,
            userExpenses: [data.userExpenses[0]]
        })
    );
    assert.equal(paidOnly.summaryStats.monthInvoices, '0.00');
    assert.equal(paidOnly.availableCash.total.amount, '-100.00');

    const jan = wallet(data, 'month-1', 2027, 31, new Date(2027, 0, 15, 12, 0, 0, 0));
    assert.equal(facet(groupById(jan, 'bank-1'), 'credit', 'cc-2').invoice, '100.00');
});

test('wallet read: instituição com dois créditos e dois débitos vinculados', () => {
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
            },
            {
                id: 'cc-2',
                name: 'Master',
                type: 'cartao_credito',
                linkedAccountId: 'bank-1',
                limit: 3000,
                closeDay: 8,
                dueDay: 15
            },
            { id: 'db-1', name: 'Débito 1', type: 'cartao_debito', linkedAccountId: 'bank-1' },
            { id: 'db-2', name: 'Débito 2', type: 'cartao_debito', linkedAccountId: 'bank-1' }
        ],
        userGains: [
            { id: 'g1', amount: 1000, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-1' }
        ],
        userExpenses: [
            { id: 'd1', amount: 40, date: '2026-12-12', isPaid: true, accountId: 'db-1', installmentCount: 1 }
        ]
    });
    const built = wallet(data);
    const g = groupById(built, 'bank-1');
    assert.deepEqual(g.linkedCreditCardIds, ['cc-1', 'cc-2']);
    assert.deepEqual(g.linkedDebitCardIds, ['db-1', 'db-2']);
    assert.equal(facet(g, 'debit', 'db-1').spend, '40.00');
    assert.equal(facet(g, 'debit', 'db-2').spend, '0.00');
    assert.equal(built.summaryStats.creditCardCount, 2);
    assert.equal(built.summaryStats.limitTotal, '8000.00');
    assert.equal(built.availableCash.total.amount, '960.00');
    assert.equal(built.groups.filter((row) => row.rowKind === 'bank').length, 1);
});

test('wallet read: isolamento patrimonial por titular no mesmo conjunto de contas', () => {
    const millena = empty({
        userProfile: { id: 'u1', name: 'Titular A', currency: 'BRL', financePreferences: {} },
        userAccounts: [bank('bank-1', { name: 'Conta A', holderUserId: 'u1' })],
        userGains: [
            { id: 'g1', amount: 1000, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-1' }
        ]
    });
    const outsider = empty({
        userProfile: { id: 'u3', name: 'Outsider', currency: 'BRL', financePreferences: {} },
        userAccounts: [bank('bank-3', { name: 'Conta Outsider', holderUserId: 'u3', balance: 50 })],
        userGains: [
            { id: 'g3', amount: 50, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-3' }
        ]
    });
    const a = wallet(millena);
    const o = wallet(outsider);
    assert.equal(a.availableCash.total.amount, '1000.00');
    assert.equal(o.availableCash.total.amount, '50.00');
    assert.equal(a.groups.some((g) => g.id === 'bank-3'), false);
    assert.equal(o.groups.some((g) => g.id === 'bank-1'), false);
    assert.notEqual(a.availableCash.total.amount, o.availableCash.total.amount);
});

test('wallet read: household no mesmo payload mantém grupos distintos por conta', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1', { name: 'Conta A', holderUserId: 'u1' }),
            bank('bank-2', { name: 'Conta B', holderUserId: 'u2', isPrimaryCash: true })
        ],
        userGains: [
            { id: 'g1', amount: 1000, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-1' },
            { id: 'g2', amount: 500, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-2' }
        ]
    });
    const built = wallet(data);
    assert.equal(groupById(built, 'bank-1').title, 'Conta A');
    assert.equal(groupById(built, 'bank-2').title, 'Conta B');
    assert.equal(built.groups.length, 2);
    assert.equal(built.accountBalance.total.amount, '1000.00');
    assert.equal(built.accountBalance.byAccount.find((r) => r.accountId === 'bank-1').amount, '1000.00');
    assert.equal(
        built.accountBalance.byAccount.some((r) => r.accountId === 'bank-2'),
        false
    );
    assert.equal(groupById(built, 'bank-2').displayCash, '0.00');
});

test('wallet read: paridade de saldos com presentation v2 nas três competências', () => {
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
        userGains: [
            { id: 'g-nov', amount: 200, date: '2026-11-12', isPaid: true, category: 'Salário', accountId: 'bank-1' },
            { id: 'g-dez', amount: 1000, date: '2026-12-10', isPaid: true, category: 'Salário', accountId: 'bank-1' },
            { id: 'g-jan', amount: 300, date: '2027-01-12', isPaid: true, category: 'Salário', accountId: 'bank-1' }
        ]
    });
    const expectedSaldo = {
        'month-11': '200.00',
        'month-12': '1000.00',
        'month-1': '1300.00'
    };
    const expectedCash = {
        'month-11': '200.00',
        'month-12': '1000.00',
        'month-1': '0.00'
    };
    for (const spec of PERIODS) {
        const now =
            spec.civilYear === 2027 ? new Date(2027, 0, 15, 12, 0, 0, 0) : new Date(2026, 11, 20, 12, 0, 0, 0);
        const w = wallet(data, spec.period, spec.civilYear, spec.throughDay, now);
        const p = presentation(data, spec.period, spec.civilYear, spec.throughDay, now);
        assert.equal(w.meta.monthIndex, spec.monthIndex);
        assert.equal(w.accountBalance.total.amount, p.accountBalance.total.amount);
        assert.equal(w.availableCash.total.amount, p.availableCash.total.amount);
        assert.equal(w.accountBalance.total.amount, expectedSaldo[spec.period]);
        assert.equal(w.availableCash.total.amount, expectedCash[spec.period]);
        assert.deepEqual(
            w.availableCash.byAccount.map((r) => [r.accountId, r.amount]),
            p.availableCash.byAccount.map((r) => [r.accountId, r.amount])
        );
        assert.deepEqual(
            w.accountBalance.byAccount.map((r) => [r.accountId, r.amount]),
            p.accountBalance.byAccount.map((r) => [r.accountId, r.amount])
        );
    }
});

test('wallet read: facetKinds só lista facetas serializadas', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1', {
                name: 'Banco',
                walletFunctions: ['bank', 'investment', 'debit']
            })
        ]
    });
    const built = wallet(data);
    const g = groupById(built, 'bank-1');
    assert.deepEqual(g.facetKinds, ['balance']);
    assert.equal(g.facets.some((f) => f.kind === 'investment'), false);
    assert.equal(g.facets.some((f) => f.kind === 'debit'), false);
    assert.equal(g.facetKinds.includes('investment'), false);
    assert.equal(g.facetKinds.includes('debit'), false);
});

test('wallet read: KPI de fatura é a soma das faturas já arredondadas', () => {
    const data = empty({
        userAccounts: [
            bank('bank-1', { name: 'Banco' }),
            {
                id: 'cc-1',
                name: 'Visa',
                type: 'cartao_credito',
                linkedAccountId: 'bank-1',
                limit: 1000,
                closeDay: 3,
                dueDay: 10
            },
            {
                id: 'cc-2',
                name: 'Master',
                type: 'cartao_credito',
                linkedAccountId: 'bank-1',
                limit: 1000,
                closeDay: 3,
                dueDay: 10
            }
        ],
        userExpenses: [
            {
                id: 'a',
                amount: 10.004,
                date: '2026-11-12',
                isPaid: false,
                accountId: 'cc-1',
                installmentCount: 1
            },
            {
                id: 'b',
                amount: 10.004,
                date: '2026-11-12',
                isPaid: false,
                accountId: 'cc-2',
                installmentCount: 1
            }
        ]
    });
    const built = wallet(data);
    const invoices = groupById(built, 'bank-1')
        .facets.filter((f) => f.kind === 'credit')
        .map((f) => f.invoice);
    const sumDisplayed = invoices.reduce((s, v) => s + parseFloat(v), 0).toFixed(2);
    assert.equal(built.summaryStats.monthInvoices, sumDisplayed);
});

test('wallet read: meta.timeZone civil America/Recife', () => {
    const built = wallet(empty({ userAccounts: [bank('bank-1')] }));
    assert.equal(built.meta.timeZone, 'America/Recife');
});

test('wallet read: facet desconhecido falha em vez de inventar saldo zero', () => {
    assert.throws(
        () => serializeWalletReadFacet({ kind: 'mystery', accountId: '', label: '', amount: '0.00' }),
        /Facet de carteira desconhecido: mystery/
    );
});
