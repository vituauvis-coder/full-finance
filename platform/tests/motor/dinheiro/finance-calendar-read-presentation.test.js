import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    buildDayDetailItems,
    buildMonthDayMap
} from '../../../../motor/dinheiro/cash-heatmap.js';
import { buildFinanceCalendarReadPresentation } from '../../../../platform/dist/finance-canonical/index.mjs';
import { buildFinanceCalendarReadPresentationFromBundle } from '../../../../back/finance-canonical-loader.js';

const accounts = [{ id: 'a1', name: 'Conta', type: 'conta_corrente', balance: 0, initialBalance: 0, isPrimaryCash: true }];

function baseData(overrides = {}) {
    return {
        userProfile: { id: 'u1', name: 'Test', currency: 'BRL', financePreferences: {} },
        userAccounts: accounts,
        userExpenses: [],
        userGains: [],
        expenseSplitRequests: { outgoing: [], incoming: [] },
        ...overrides
    };
}

test('month: paridade buildMonthDayMap no dia civil', () => {
    const data = baseData({
        userExpenses: [{ id: 'e1', amount: 100, date: '2026-01-10T15:00:00', accountId: 'a1' }]
    });
    const built = buildFinanceCalendarReadPresentation(data, {
        period: 'month-1',
        civilYear: 2026,
        now: new Date('2026-01-20T12:00:00')
    });
    const motor = buildMonthDayMap(data.userExpenses, [], data.userAccounts, 2026, 0);
    assert.equal(built.meta.version, 1);
    assert.equal(built.meta.semantics, 'cashFlow');
    const row = built.month.days.find((d) => d.day === 10);
    assert.equal(row.totalSaida, '100.00');
    assert.equal(row.totalSaida, motor.get(10).totalSaida.toFixed(2));
});

test('cofrinho viagem não entra no heatmap de saída', () => {
    const data = baseData({
        userExpenses: [
            { id: 'e1', amount: 100, date: '2026-01-10', accountId: 'a1' },
            {
                id: 'e2',
                amount: 200,
                date: '2026-01-11',
                accountId: 'a1',
                paidFromCofrinho: true,
                category: 'Viagens'
            }
        ]
    });
    const built = buildFinanceCalendarReadPresentation(data, {
        period: 'month-1',
        civilYear: 2026,
        now: new Date('2026-01-31')
    });
    const d11 = built.month.days.find((d) => d.day === 11);
    assert.equal(d11.totalSaida, '0.00');
});

test('pendente vs liquidado: cashSaldo inclui balanceEnd', () => {
    const data = baseData({
        userExpenses: [
            {
                id: 'e1',
                amount: 200,
                date: '2026-12-01T12:00:00',
                accountId: 'a1',
                isPaid: false,
                description: 'Bruna'
            }
        ],
        userGains: [
            { id: 'g1', amount: 704, date: '2026-12-01T12:00:00', accountId: 'a1', isPaid: false, description: 'Caju' },
            { id: 'g2', amount: 100, date: '2026-12-01T12:00:00', accountId: 'a1', isPaid: true, description: 'OK' }
        ],
        userAccounts: [{ ...accounts[0], initialBalance: 1000, balance: 1000 }]
    });
    const flow = buildFinanceCalendarReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        semantics: 'cashFlow',
        detailDay: 1,
        now: new Date('2026-12-15')
    });
    const saldo = buildFinanceCalendarReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        semantics: 'cashSaldo',
        now: new Date('2026-12-15')
    });
    const d1flow = flow.month.days.find((d) => d.day === 1);
    const d1saldo = saldo.month.days.find((d) => d.day === 1);
    assert.ok(parseFloat(d1flow.totalEntrada) > parseFloat(d1saldo.totalInSettled));
    assert.equal(d1saldo.balanceEnd, '100.00');
    assert.equal(Number(d1saldo.totalOutSettled), 0);
    const pending = flow.dayDetail.items.find((i) => i.id === 'exp-e1');
    assert.equal(pending?.pending, true);
});

test('dayDetail alinha com motor no vencimento de fatura', () => {
    const cardAccounts = [
        { id: 'c1', name: 'Nubank', type: 'cartao_credito', dueDay: 15, closeDay: 1 }
    ];
    const data = baseData({
        userAccounts: cardAccounts,
        userExpenses: [{ id: 'e1', amount: 50, date: '2025-12-20', accountId: 'c1' }]
    });
    const built = buildFinanceCalendarReadPresentation(data, {
        period: 'month-1',
        civilYear: 2026,
        detailDay: 15,
        now: new Date('2026-01-31')
    });
    const motor = buildDayDetailItems(data.userExpenses, [], cardAccounts, 2026, 0, 15);
    const inv = built.dayDetail.items.find((i) => i.kind === 'invoice');
    const invMotor = motor.find((i) => i.kind === 'invoice');
    assert.ok(inv);
    assert.equal(inv.amount, invMotor.amount.toFixed(2));
});

test('year view soma meses como buildYearMonthMap', () => {
    const data = baseData({
        userExpenses: [
            { id: 'e1', amount: 40, date: '2026-01-05', accountId: 'a1' },
            { id: 'e2', amount: 60, date: '2026-01-20', accountId: 'a1' },
            { id: 'e3', amount: 30, date: '2026-02-10', accountId: 'a1' }
        ]
    });
    const built = buildFinanceCalendarReadPresentation(data, {
        period: 'civil-year',
        civilYear: 2026,
        view: 'year',
        now: new Date('2026-06-01')
    });
    const jan = built.year.months.find((m) => m.monthIndex === 0);
    assert.equal(jan.totalSaida, '100.00');
    assert.equal(built.month, null);
});

test('API externa month-N usa mês civil (month-3 = março, índice 2)', () => {
    const data = baseData({
        userExpenses: [{ id: 'e1', amount: 77, date: '2026-03-01', accountId: 'a1' }]
    });
    const built = buildFinanceCalendarReadPresentation(data, {
        period: 'month-3',
        civilYear: 2026,
        now: new Date('2026-03-31')
    });
    assert.equal(built.meta.monthIndex, 2);
    assert.equal(built.meta.civilMonth, 3);
    const motor = buildMonthDayMap(data.userExpenses, [], data.userAccounts, 2026, 2);
    const d1 = built.month.days.find((d) => d.day === 1);
    assert.equal(d1.totalSaida, motor.get(1).totalSaida.toFixed(2));
});

test('loader dist expõe builder calendário', async () => {
    const data = baseData();
    const built = await buildFinanceCalendarReadPresentationFromBundle(data, {
        period: 'month-12',
        civilYear: 2026
    });
    assert.equal(built.meta.version, 1);
});

test('meta fixa timeZone America/Recife', () => {
    const built = buildFinanceCalendarReadPresentation(baseData(), {
        period: 'month-12',
        civilYear: 2026,
        now: new Date('2026-12-20')
    });
    assert.equal(built.meta.timeZone, 'America/Recife');
});