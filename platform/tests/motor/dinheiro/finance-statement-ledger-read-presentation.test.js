import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acceptedOutgoingSplits } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/splitRequestsForBalance.ts';
import { buildMonthLedgerItems } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/monthLedger.ts';
import {
    enrichLedgerExtratoItems,
    enrichLedgerExtratoItemsForYear
} from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/ledgerExtratoEnrichment.ts';
import { enrichLedgerItems } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/ledgerItemVisual.ts';
import { computeWalletSaldoThroughCivilDay } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/walletSaldoByAccount.ts';
import { buildFinanceCalendarReadPresentation } from '../../../../platform/dist/finance-canonical/index.mjs';

const accounts = [
    {
        id: 'a1',
        name: 'Conta',
        type: 'conta_corrente',
        balance: 5000,
        initialBalance: 5000,
        isPrimaryCash: true
    }
];

const card = {
    id: 'cc1',
    name: 'Visa',
    type: 'cartao_credito',
    linkedAccountId: 'a1',
    limit: 3000,
    closeDay: 3,
    dueDay: 10
};

function baseData(overrides = {}) {
    return {
        userProfile: { id: 'u1', currency: 'BRL', financePreferences: {} },
        userAccounts: accounts,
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

function webExtratoMonth(data, year, monthIndex, filterDay = null, now = new Date()) {
    const expenses = data.userExpenses ?? [];
    const gains = data.userGains ?? [];
    const accs = data.userAccounts ?? [];
    const dayDetailOptions = {
        extrato: true,
        splitRequests: acceptedOutgoingSplits(data.expenseSplitRequests)
    };
    const raw = buildMonthLedgerItems(
        expenses,
        gains,
        accs,
        year,
        monthIndex,
        filterDay,
        dayDetailOptions
    );
    const base = enrichLedgerItems(raw, expenses, gains, accs);
    return enrichLedgerExtratoItems({
        items: base,
        expenses,
        gains,
        accounts: accs,
        userProfile: data.userProfile,
        splitBundle: data.expenseSplitRequests,
        year,
        monthIndex,
        filterDay
    });
}

function apiLines(data, opts) {
    const built = buildFinanceCalendarReadPresentation(data, {
        period: opts.period ?? 'month-12',
        civilYear: opts.civilYear ?? 2026,
        now: opts.now ?? new Date(2026, 11, 20, 12, 0, 0, 0),
        includeLedger: true,
        ledgerScope: opts.ledgerScope ?? 'month',
        ledgerDay: opts.ledgerDay,
        throughDay: opts.throughDay
    });
    assert.equal(built.meta.version, 2);
    assert.ok(built.ledger?.lines?.length >= 0);
    return built;
}

test('calendar sem includeLedger permanece v1 e sem bloco ledger', () => {
    const data = baseData({
        userExpenses: [{ id: 'e1', amount: 50, date: '2026-12-05', accountId: 'a1' }]
    });
    const built = buildFinanceCalendarReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        now: new Date(2026, 11, 20)
    });
    assert.equal(built.meta.version, 1);
    assert.equal(built.ledger, undefined);
    assert.equal(built.month.days.find((d) => d.day === 5).totalSaida, '50.00');
});

test('paridade mensal: ids e valores vs DashboardMonthLedger', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = baseData({
        userAccounts: [accounts[0], card],
        userExpenses: [
            {
                id: 'shop',
                amount: 120,
                date: '2026-11-15',
                accountId: 'cc1',
                installmentCount: 1,
                isPaid: false,
                cashOutConfirmedPeriods: JSON.stringify(['2026-12-10'])
            },
            {
                id: 'rent',
                amount: 80,
                date: '2026-12-05',
                accountId: 'a1',
                isPaid: true,
                installmentCount: 1
            }
        ],
        userGains: [
            { id: 'salary', amount: 5000, date: '2026-12-01', accountId: 'a1', isPaid: true, category: 'Salário' }
        ]
    });
    const web = webExtratoMonth(data, 2026, 11, null, now);
    const built = apiLines(data, { now, throughDay: 20 });
    const webById = new Map(web.map((w) => [w.id, w]));
    for (const line of built.ledger.lines) {
        if (line.id.includes('carry')) continue;
        const w = webById.get(line.id);
        if (!w) continue;
        assert.equal(line.amount, (Math.round(Number(w.amount) * 100) / 100).toFixed(2));
    }
    assert.ok(built.ledger.dayGroups.length > 0);
});

test('extrato diário ≡ recorte do mensal no mesmo dia', () => {
    const now = new Date(2026, 11, 15, 12, 0, 0, 0);
    const data = baseData({
        userExpenses: [
            { id: 'a', amount: 30, date: '2026-12-10', accountId: 'a1' },
            { id: 'b', amount: 40, date: '2026-12-11', accountId: 'a1' }
        ]
    });
    const month = apiLines(data, { now, ledgerScope: 'month' });
    const day = apiLines(data, { now, ledgerScope: 'day', ledgerDay: 10, detailDay: 10 });
    const monthDay10 = month.ledger.lines.filter((l) => l.day === 10);
    assert.equal(day.ledger.lines.length, monthDay10.length);
    for (const d of day.ledger.lines) {
        const m = monthDay10.find((x) => x.id === d.id);
        assert.ok(m);
        assert.equal(d.amount, m.amount);
    }
});

test('saldo diário concilia computeWalletSaldoThroughCivilDay', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = baseData({
        userGains: [{ id: 'g1', amount: 1000, date: '2026-12-01', accountId: 'a1', isPaid: true }],
        userExpenses: [{ id: 'e1', amount: 200, date: '2026-12-03', accountId: 'a1', isPaid: true }]
    });
    const built = apiLines(data, { now });
    const row = built.ledger.dayBalances.find((d) => d.day === 3);
    assert.ok(row);
    const expected = computeWalletSaldoThroughCivilDay(data, 2026, 11, 3, { now });
    assert.equal(row.balanceEnd, expected.toFixed(2));
});

test('cofrinho viagem aparece no extrato e não duplica no heatmap', () => {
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
    const cal = buildFinanceCalendarReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        now
    });
    assert.equal(cal.month.days.find((d) => d.day === 8).totalSaida, '0.00');
    const built = apiLines(data, { now });
    assert.ok(built.ledger.lines.some((l) => l.paidFromCofrinho));
});

test('desempenho: payload ledger mensal vs calendário base', () => {
    const now = new Date(2026, 11, 20);
    const data = baseData({
        userExpenses: Array.from({ length: 40 }, (_, i) => ({
            id: `e${i}`,
            amount: 10 + i,
            date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`,
            accountId: 'a1'
        }))
    });
    const t0 = performance.now();
    const base = buildFinanceCalendarReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        now
    });
    const t1 = performance.now();
    const full = buildFinanceCalendarReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        now,
        includeLedger: true,
        ledgerScope: 'month'
    });
    const t2 = performance.now();
    const baseBytes = JSON.stringify(base).length;
    const fullBytes = JSON.stringify(full).length;
    assert.ok(t1 - t0 < 500, 'calendário base deve ser rápido');
    assert.equal(base.meta.version, 1);
    assert.equal(full.meta.version, 2);
    assert.ok(fullBytes > baseBytes);
    assert.ok(t2 - t1 < 3000, `ledger mensal ${(t2 - t1).toFixed(0)}ms payload ${fullBytes} bytes`);
});