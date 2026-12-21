import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildMonthDayDetailItemsMap } from '../../../../motor/dinheiro/cash-heatmap.js';
import { gainCountsAsIncome } from '../../../../platform/finance-canonical/src/frentes/dinheiro/domain/gainIncome.ts';
import { isPayrollLoanEstornoGain } from '../../../../platform/finance-canonical/src/frentes/dinheiro/domain/gainEstorno.ts';
import { acceptedOutgoingSplits } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/splitRequestsForBalance.ts';
import {
    buildCashBalanceMonthSnapshotCache,
    getCashBalanceDaySnapshot
} from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/cashBalanceMonthHistory.ts';
import { buildDayDetailItemsTyped } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/cashHeatmap.ts';
import {
    computeWalletSaldoThroughCivilDay,
    computeWalletSaldoThroughCivilDaysInMonth
} from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/walletSaldoByAccount.ts';
import { calendarWalletGains } from '../../../../platform/finance-canonical/src/frentes/calendar/calendarWalletGains.ts';
import { buildFinanceCalendarReadPresentation } from '../../../../platform/dist/finance-canonical/index.mjs';

function gainsForCashSaldoDayDetail(gains) {
    return (gains ?? []).filter((g) => gainCountsAsIncome(g) || isPayrollLoanEstornoGain(g));
}

/** Repro do caminho defeituoso em `1deb4e3` (mapa mensal ≠ motor oficial). */
function brokenPerfByDayMap(data, year, monthIndex) {
    const expenses = data.userExpenses ?? [];
    const gains = data.userGains ?? [];
    const accounts = data.userAccounts ?? [];
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    return buildMonthDayDetailItemsMap(
        expenses,
        gainsForCashSaldoDayDetail(gains),
        accounts,
        year,
        monthIndex,
        { cashSaldo: true, allExpenses: expenses, userProfile: data.userProfile ?? null },
        Array.from({ length: daysInMonth }, (_, i) => i + 1)
    );
}

test('computeWalletSaldoThroughCivilDaysInMonth ≡ computeWalletSaldoThroughCivilDay por dia', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const data = {
        userProfile: { id: 'u1', currency: 'BRL' },
        userAccounts: [
            {
                id: 'a1',
                name: 'Conta',
                type: 'conta_corrente',
                balance: 10_000,
                initialBalance: 10_000,
                isPrimaryCash: true
            }
        ],
        userExpenses: Array.from({ length: 40 }, (_, i) => ({
            id: `e${i}`,
            amount: 30 + i,
            date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`,
            accountId: 'a1',
            isPaid: i % 3 !== 0,
            installmentCount: 1
        })),
        userGains: [
            { id: 'g1', amount: 5000, date: '2026-11-05', accountId: 'a1', isPaid: true, category: 'Salário' }
        ]
    };
    const series = computeWalletSaldoThroughCivilDaysInMonth(data, 2026, 10, { now });
  const daysInMonth = 30;
    for (let day = 1; day <= daysInMonth; day++) {
        const official = computeWalletSaldoThroughCivilDay(data, 2026, 10, day, { now });
        assert.equal(series.get(day), official, `dia ${day}`);
    }
});

test('rateio aceito: mapa cashSaldo sem splitRequests diverge; cache oficial mantém paridade', () => {
    const now = new Date(2026, 11, 20);
    const data = {
        userProfile: { id: 'u1', currency: 'BRL' },
        userAccounts: [
            {
                id: 'a1',
                name: 'Conta',
                type: 'conta_corrente',
                balance: 5000,
                initialBalance: 5000,
                isPrimaryCash: true
            }
        ],
        userExpenses: [
            {
                id: 'dinner',
                amount: 300,
                date: '2026-12-10',
                accountId: 'a1',
                isPaid: true,
                installmentCount: 1
            }
        ],
        userGains: [],
        expenseSplitRequests: {
            outgoing: [
                {
                    id: 'sr1',
                    status: 'ACCEPTED',
                    splitScope: 'FULL_EXPENSE',
                    sourceExpenseId: 'dinner',
                    amount: 100
                }
            ],
            incoming: []
        }
    };
    const day = 10;
    const splitRequests = acceptedOutgoingSplits(data.expenseSplitRequests);
    const brokenMap = brokenPerfByDayMap(data, 2026, 11);
    const officialItems = buildDayDetailItemsTyped(
        data.userExpenses,
        data.userGains ?? [],
        data.userAccounts,
        2026,
        11,
        day,
        {
            cashSaldo: true,
            splitRequests,
            allExpenses: data.userExpenses,
            userProfile: data.userProfile
        }
    );
    const mapItems = brokenMap.get(day) ?? [];
    const officialNet = officialItems.find((i) => i.id === 'exp-dinner')?.amount;
    const mapNet = mapItems.find((i) => i.id === 'exp-dinner')?.amount;
    assert.notEqual(mapNet, officialNet, 'mapa 1deb4e3 ignora splitRequests no valor líquido');
    const official = computeWalletSaldoThroughCivilDay(data, 2026, 11, day, { now });
    const cache = buildCashBalanceMonthSnapshotCache(data, 2026, 11, { now });
    assert.equal(cache.get(day).balanceEnd, official);
});

test('jan/2027 dia 15: ledger dayBalances com walletGains (série mês seguinte)', () => {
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
    const data = {
        userProfile: { id: 'u1', currency: 'BRL', financePreferences: {} },
        userAccounts: [
            {
                id: 'a1',
                name: 'Conta',
                type: 'conta_corrente',
                balance: 8000,
                initialBalance: 8000,
                isPrimaryCash: true
            }
        ],
        userExpenses: [],
        userGains: gains,
        userCategories: { expenses: [], gains: [] },
        expenseSplitRequests: { outgoing: [], incoming: [] },
        cofrinhoBuckets: [],
        cofrinhoApplications: [],
        cofrinhoMonthlyBalances: []
    };
    const now = new Date('2027-01-20');
    const walletGains = calendarWalletGains(data, {
        view: 'month',
        monthIndex: 0,
        civilYear: 2027,
        now
    });
    const day = 15;
    const cache = buildCashBalanceMonthSnapshotCache(data, 2027, 0, { now, walletGains });
    const officialFallback = computeWalletSaldoThroughCivilDay(data, 2027, 0, day, {
        now,
        gainsInPeriod: walletGains
    });
    assert.equal(cache.get(day).balanceEnd, officialFallback);
    const built = buildFinanceCalendarReadPresentation(data, {
        period: 'month-1',
        civilYear: 2027,
        now,
        includeLedger: true,
        throughDay: 20
    });
    const lb = built.ledger.dayBalances.find((d) => d.day === day);
    assert.ok(lb);
    assert.equal(lb.balanceEnd, officialFallback.toFixed(2));
});