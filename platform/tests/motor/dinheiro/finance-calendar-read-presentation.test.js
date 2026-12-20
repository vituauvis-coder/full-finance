import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    buildDayDetailItems,
    buildMonthDayMap
} from '../../../../motor/dinheiro/cash-heatmap.js';
import {
    buildFinanceCalendarReadPresentation,
    calendarWalletGains
} from '../../../../platform/dist/finance-canonical/index.mjs';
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

function salarySeriesThreeMonths({ gid = 'g-salary', amount = 5000, day = 5, lastMonth = 12 }) {
    return [
        {
            id: 'g1',
            amount,
            description: 'Salário série',
            category: 'Salário',
            accountId: 'a1',
            recurrenceGroupId: gid,
            date: `2026-01-${String(day).padStart(2, '0')}`,
            isPaid: true
        },
        {
            id: 'g2',
            amount,
            description: 'Salário série',
            category: 'Salário',
            accountId: 'a1',
            recurrenceGroupId: gid,
            date: `2026-06-${String(day).padStart(2, '0')}`,
            isPaid: true
        },
        {
            id: 'g3',
            amount,
            description: 'Salário série',
            category: 'Salário',
            accountId: 'a1',
            recurrenceGroupId: gid,
            date: `2026-${String(lastMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
            isPaid: false
        }
    ];
}

test('jan/2027: heatmap inclui projeção de série (paridade WalletTriPanel)', () => {
    const now = new Date('2027-01-20T12:00:00');
    const data = baseData({ userGains: salarySeriesThreeMonths({ amount: 5000, day: 5 }) });
    const built = buildFinanceCalendarReadPresentation(data, {
        period: 'month-1',
        civilYear: 2027,
        now
    });
    const wallet = calendarWalletGains(data, {
        view: 'month',
        monthIndex: 0,
        civilYear: 2027,
        now
    });
    assert.equal(wallet.length, 1);
    assert.equal(wallet[0].amount, 5000);
    const d5 = built.month.days.find((d) => d.day === 5);
    assert.equal(d5.totalEntrada, '5000.00');
});

test('jan/2027: VR projetado no dia civil da âncora (virada de ano)', () => {
    const gid = 'vr-series';
    const amount = 1200;
    const gains = [
        {
            id: 'v10',
            amount,
            description: 'VR série',
            category: 'VR',
            accountId: 'a1',
            recurrenceGroupId: gid,
            date: '2026-10-15',
            isPaid: true
        },
        {
            id: 'v11',
            amount,
            description: 'VR série',
            category: 'VR',
            accountId: 'a1',
            recurrenceGroupId: gid,
            date: '2026-11-15',
            isPaid: true
        },
        {
            id: 'v12',
            amount,
            description: 'VR série',
            category: 'VR',
            accountId: 'a1',
            recurrenceGroupId: gid,
            date: '2026-12-15',
            isPaid: false
        }
    ];
    const now = new Date('2027-01-20');
    const data = baseData({ userGains: gains });
    const built = buildFinanceCalendarReadPresentation(data, {
        period: 'month-1',
        civilYear: 2027,
        detailDay: 15,
        semantics: 'cashFlow',
        now
    });
    const d15 = built.month.days.find((d) => d.day === 15);
    assert.equal(d15.totalEntrada, amount.toFixed(2));
    const gainLine = built.dayDetail.items.find((i) => i.kind === 'gain');
    assert.ok(gainLine);
    assert.equal(gainLine.amount, amount.toFixed(2));
});

test('dez/2026 gravado e jan/2027 projetado sem alterar dezembro', () => {
    const gains = salarySeriesThreeMonths({ amount: 4000, day: 5, lastMonth: 12 });
    const data = baseData({ userGains: gains });
    const dec = buildFinanceCalendarReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        now: new Date('2026-12-20')
    });
    assert.equal(dec.month.days.find((d) => d.day === 5).totalEntrada, '4000.00');
    const jan = buildFinanceCalendarReadPresentation(data, {
        period: 'month-1',
        civilYear: 2027,
        now: new Date('2027-01-10')
    });
    assert.equal(jan.month.days.find((d) => d.day === 5).totalEntrada, '4000.00');
});

test('jan/2027: série «mês seguinte» no dia 15 (regressão homolog)', () => {
    const gains = [];
    for (let m = 0; m < 11; m += 1) {
        gains.push({
            id: `vi-${m}`,
            amount: 1000,
            description: 'Valor inteiro',
            category: 'Salário',
            accountId: 'a1',
            recurrenceGroupId: 'sal-a',
            date: `2026-${String(m + 1).padStart(2, '0')}-01`,
            isPaid: true
        });
    }
    for (let m = 8; m < 12; m += 1) {
        gains.push({
            id: `ms-${m}`,
            amount: 1300,
            description: 'Mês seguinte',
            category: 'Salário',
            accountId: 'a1',
            recurrenceGroupId: 'sal-b',
            date: `2026-${String(m + 1).padStart(2, '0')}-15`,
            isPaid: m < 11
        });
    }
    const data = baseData({ userGains: gains });
    const built = buildFinanceCalendarReadPresentation(data, {
        period: 'month-1',
        civilYear: 2027,
        now: new Date('2027-01-20')
    });
    const d15 = built.month.days.find((d) => d.day === 15);
    assert.equal(d15.totalEntrada, '1300.00');
});

test('semantics extrato: dayDetail com flag extrato no builder', () => {
    const data = baseData({
        userExpenses: [
            {
                id: 'e-trip',
                amount: 90,
                date: '2026-12-10T12:00:00',
                accountId: 'a1',
                paidFromCofrinho: true,
                category: 'Viagens'
            }
        ]
    });
    const ex = buildFinanceCalendarReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        detailDay: 10,
        semantics: 'extrato',
        now: new Date('2026-12-31')
    });
    assert.equal(ex.meta.semantics, 'extrato');
    assert.ok(ex.dayDetail.items.some((i) => i.paidFromCofrinho));
});

test('visão anual: projeções em meses futuros do ano civil', () => {
    const data = baseData({ userGains: salarySeriesThreeMonths({ amount: 2500, day: 1 }) });
    const built = buildFinanceCalendarReadPresentation(data, {
        period: 'civil-year',
        civilYear: 2027,
        view: 'year',
        now: new Date('2027-01-10')
    });
    const jan = built.year.months.find((m) => m.monthIndex === 0);
    assert.equal(jan.totalEntrada, '2500.00');
});