import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acceptedOutgoingSplits } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/splitRequestsForBalance.ts';
import { buildMonthLedgerItems } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/monthLedger.ts';
import { enrichLedgerExtratoItems } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/ledgerExtratoEnrichment.ts';
import { enrichLedgerItems } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/ledgerItemVisual.ts';
import { buildFinanceCalendarReadPresentation } from '../../../../platform/dist/finance-canonical/index.mjs';

const checking = {
    id: 'a1',
    name: 'Conta',
    type: 'conta_corrente',
    balance: 10_000,
    initialBalance: 10_000,
    isPrimaryCash: true
};

const card = {
    id: 'cc1',
    name: 'Visa',
    type: 'cartao_credito',
    linkedAccountId: 'a1',
    limit: 5000,
    closeDay: 3,
    dueDay: 10
};

function extratoApi(data, { now = new Date(2026, 11, 20, 12, 0, 0, 0), monthIndex = 11 } = {}) {
    const built = buildFinanceCalendarReadPresentation(data, {
        period: `month-${monthIndex + 1}`,
        civilYear: 2026,
        now,
        includeLedger: true,
        ledgerScope: 'month'
    });
    return built.ledger.lines.filter((l) => !String(l.id).includes('carry'));
}

function webExtrato(data, year, monthIndex, now) {
    const dayDetailOptions = {
        extrato: true,
        splitRequests: acceptedOutgoingSplits(data.expenseSplitRequests)
    };
    const raw = buildMonthLedgerItems(
        data.userExpenses ?? [],
        data.userGains ?? [],
        data.userAccounts ?? [],
        year,
        monthIndex,
        null,
        dayDetailOptions
    );
    const base = enrichLedgerItems(raw, data.userExpenses, data.userGains, data.userAccounts);
    return enrichLedgerExtratoItems({
        items: base,
        expenses: data.userExpenses ?? [],
        gains: data.userGains ?? [],
        accounts: data.userAccounts ?? [],
        userProfile: data.userProfile,
        splitBundle: data.expenseSplitRequests,
        year,
        monthIndex,
        filterDay: null
    }).filter((l) => !l.ledgerCarryMonth);
}

function baseData(overrides = {}) {
    return {
        userProfile: { id: 'u1', currency: 'BRL', financePreferences: {} },
        userAccounts: [checking],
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

function lineByExpenseId(lines, id) {
    return lines.find((l) => l.id.endsWith(`exp-${id}`) || l.id.includes(`:exp-${id}`));
}

test('fixa quitada: isPaid false + competência confirmada → Pago, liquidated, slot done', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = baseData({
        userExpenses: [
            {
                id: 'rent',
                amount: 120,
                description: 'Aluguel',
                date: '2026-01-11',
                accountId: 'a1',
                recurringMonthly: true,
                installmentCount: 1,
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
            }
        ]
    });
    const web = webExtrato(data, 2026, 11, now);
    const api = extratoApi(data, { now });
    const w = web.find((x) => x.title.includes('Aluguel'));
    const a = lineByExpenseId(api, 'rent');
    assert.ok(w);
    assert.ok(a);
    assert.equal(w.pending, false);
    assert.equal(w.status, 'Pago');
    assert.equal(w.cashOutPaySlot, 'done');
    assert.equal(a.pending, false);
    assert.equal(a.status, 'Pago');
    assert.equal(a.liquidated, true);
    assert.equal(a.cashOutPaySlot, 'done');
});

test('fixa pendente: dez sem confirmação no período → Confirmar pagamento, todo', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = baseData({
        userExpenses: [
            {
                id: 'rent',
                amount: 80,
                date: '2026-01-11',
                accountId: 'a1',
                recurringMonthly: true,
                installmentCount: 1,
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
                    '2026-11'
                ])
            }
        ]
    });
    const web = webExtrato(data, 2026, 11, now);
    const api = extratoApi(data, { now });
    const w = web.find((x) => x.id.includes('rent'));
    const a = lineByExpenseId(api, 'rent');
    assert.ok(w);
    assert.ok(a);
    assert.equal(w.cashOutPaySlot, 'todo');
    assert.equal(w.pending, true);
    assert.equal(a.cashOutPaySlot, 'todo');
    assert.equal(a.pending, true);
    assert.equal(a.liquidated, false);
    assert.equal(a.status, 'Confirmar pagamento');
});

test('à vista quitada com isPaid true', () => {
    const now = new Date(2026, 11, 15);
    const data = baseData({
        userExpenses: [
            {
                id: 'pix',
                amount: 45,
                date: '2026-12-08',
                accountId: 'a1',
                isPaid: true,
                installmentCount: 1
            }
        ]
    });
    const api = extratoApi(data, { now });
    const line = lineByExpenseId(api, 'pix');
    assert.equal(line.pending, false);
    assert.equal(line.status, 'Pago');
    assert.equal(line.liquidated, true);
});

test('parcela cartão confirmada no vencimento', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = baseData({
        userAccounts: [checking, card],
        userExpenses: [
            {
                id: 'shop',
                amount: 300,
                date: '2026-09-15',
                accountId: 'cc1',
                installmentCount: 4,
                isPaid: true,
                cashOutConfirmedPeriods: JSON.stringify(['2026-12-10'])
            }
        ]
    });
    const api = extratoApi(data, { now });
    const line = api.find((l) => l.kind === 'invoice' || l.id.includes('shop'));
    assert.ok(line);
    if (line.kind === 'invoice') {
        assert.equal(line.pending, false);
        assert.equal(line.status, 'Pago');
    }
});

test('entrada recebida vs pendente', () => {
    const now = new Date(2026, 11, 20);
    const data = baseData({
        userGains: [
            { id: 'sal', amount: 5000, date: '2026-12-01', accountId: 'a1', isPaid: true, category: 'Salário' },
            { id: 'fre', amount: 200, date: '2026-12-05', accountId: 'a1', isPaid: false, category: 'Freela' }
        ]
    });
    const api = extratoApi(data, { now });
    const sal = api.find((l) => l.id.includes('sal'));
    const fre = api.find((l) => l.id.includes('fre'));
    assert.equal(sal.pending, false);
    assert.equal(sal.status, 'Recebido');
    assert.equal(sal.liquidated, true);
    assert.equal(fre.pending, true);
    assert.equal(fre.status, 'Pendente');
    assert.equal(fre.liquidated, false);
});

test('cofrinho viagem: presente no extrato, não liquidado em caixa', () => {
    const now = new Date(2026, 11, 20);
    const data = baseData({
        userExpenses: [
            {
                id: 'trip',
                amount: 90,
                date: '2026-12-08',
                accountId: 'a1',
                paidFromCofrinho: true,
                category: 'Viagens'
            }
        ]
    });
    const api = extratoApi(data, { now });
    const line = lineByExpenseId(api, 'trip');
    assert.ok(line?.paidFromCofrinho);
    assert.equal(line.liquidated, false);
    assert.equal(line.pending, false);
});

test('liquidated distingue pagamento (pending) de impacto no caixa', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = baseData({
        userExpenses: [
            {
                id: 'rent',
                amount: 120,
                date: '2026-01-11',
                accountId: 'a1',
                recurringMonthly: true,
                installmentCount: 1,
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
            },
            {
                id: 'open',
                amount: 50,
                date: '2026-01-11',
                accountId: 'a1',
                recurringMonthly: true,
                installmentCount: 1,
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
                    '2026-11'
                ])
            }
        ]
    });
    const api = extratoApi(data, { now });
    const paid = lineByExpenseId(api, 'rent');
    const open = lineByExpenseId(api, 'open');
    assert.equal(paid.pending, false);
    assert.equal(paid.liquidated, true);
    assert.equal(open.pending, true);
    assert.equal(open.liquidated, false);
});

test('rateio aceito na despesa: paga no extrato e liquidada no caixa', () => {
    const now = new Date(2026, 11, 20);
    const data = baseData({
        userExpenses: [
            {
                id: 'dinner',
                amount: 200,
                date: '2026-12-07',
                isPaid: true,
                accountId: 'a1',
                installmentCount: 1
            }
        ],
        expenseSplitRequests: {
            outgoing: [
                {
                    id: 'sr-ok',
                    status: 'ACCEPTED',
                    splitScope: 'FULL_EXPENSE',
                    sourceExpenseId: 'dinner',
                    amount: 100
                }
            ],
            incoming: []
        }
    });
    const api = extratoApi(data, { now });
    const line = lineByExpenseId(api, 'dinner');
    assert.equal(line.pending, false);
    assert.equal(line.status, 'Pago');
    assert.equal(line.liquidated, true);
    assert.ok(!api.some((l) => l.rateioPendente));
});

test('estorno folha recebido: no extrato com liquidated no caixa', () => {
    const now = new Date(2026, 11, 20);
    const data = baseData({
        userGains: [
            {
                id: 'est',
                amount: 350,
                date: '2026-12-05',
                isPaid: true,
                category: 'Salário',
                description: 'Estorno empréstimo consignado',
                accountId: 'a1'
            }
        ]
    });
    const api = extratoApi(data, { now });
    const line = api.find((l) => l.id.includes('est'));
    assert.ok(line);
    assert.equal(line.pending, false);
    assert.equal(line.status, 'Recebido');
    assert.equal(line.liquidated, true);
});

test('preservação homolog dez: paridade web motor + dayBalances (critério 29 linhas / 12 saldos)', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = baseData({
        userGains: [
            { id: 'g1', amount: 5000, date: '2026-12-01', accountId: 'a1', isPaid: true, category: 'Salário' }
        ],
        userExpenses: Array.from({ length: 8 }, (_, i) => ({
            id: `e${i}`,
            amount: 40 + i,
            date: `2026-12-${String(3 + i).padStart(2, '0')}`,
            accountId: 'a1',
            isPaid: i % 2 === 0,
            installmentCount: 1
        }))
    });
    const web = webExtrato(data, 2026, 11, now);
    const api = extratoApi(data, { now, throughDay: 20 });
    const cal = buildFinanceCalendarReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        semantics: 'cashSaldo',
        now,
        throughDay: 20,
        includeLedger: true,
        ledgerScope: 'month'
    });
    assert.equal(api.length, web.length);
    for (const w of web) {
        const a = api.find((l) => l.id === w.id);
        assert.ok(a, w.id);
        assert.equal(a.amount, (Math.round(Number(w.amount) * 100) / 100).toFixed(2));
    }
    const saldoDays = cal.ledger.dayBalances.filter((d) => d.day <= 20);
    assert.equal(saldoDays.length, cal.month.days.filter((d) => d.day <= 20 && d.balanceEnd != null).length);
    for (const lb of saldoDays) {
        const cd = cal.month.days.find((d) => d.day === lb.day);
        assert.equal(lb.balanceEnd, cd.balanceEnd);
    }
});

test('rateio pendente mantém status Pendente e não liquidado', () => {
    const now = new Date(2026, 11, 20);
    const data = baseData({
        userExpenses: [
            { id: 'dinner', amount: 120, date: '2026-12-10', accountId: 'a1', isPaid: true, installmentCount: 1 }
        ],
        expenseSplitRequests: {
            outgoing: [
                {
                    id: 's1',
                    status: 'PENDING',
                    splitScope: 'FULL_EXPENSE',
                    sourceExpenseId: 'dinner',
                    amount: 60,
                    recipient: { name: 'Colega' }
                }
            ],
            incoming: []
        }
    });
    const api = extratoApi(data, { now });
    const rateio = api.find((l) => l.rateioPendente || l.kind === 'rateio');
    assert.ok(rateio);
    assert.equal(rateio.pending, true);
    assert.equal(rateio.liquidated, false);
});