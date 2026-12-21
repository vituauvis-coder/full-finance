import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    buildCashBalanceMonthDaySections,
    buildCashBalanceMonthSnapshotCache,
    getCashBalanceDaySnapshot
} from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/cashBalanceMonthHistory.ts';
import { computeWalletSaldoThroughCivilDay } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/walletSaldoByAccount.ts';

function dataFixture() {
    return {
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
                id: 'e1',
                amount: 100,
                date: '2026-11-15',
                accountId: 'a1',
                isPaid: true,
                installmentCount: 1
            },
            {
                id: 'e2',
                amount: 80,
                date: '2026-11-20',
                accountId: 'a1',
                isPaid: false,
                recurringMonthly: true,
                installmentCount: 1,
                cashOutConfirmedPeriods: JSON.stringify(['2026-11'])
            }
        ],
        userGains: [
            { id: 'g1', amount: 2000, date: '2026-11-05', accountId: 'a1', isPaid: true, category: 'Salário' }
        ]
    };
}

test('cache mensal cashSaldo equivale a snapshots por dia', () => {
    const data = dataFixture();
    const now = new Date(2026, 11, 15);
    const cache = buildCashBalanceMonthSnapshotCache(data, 2026, 10, now);
    for (const day of [5, 15, 20, 28]) {
        const viaCache = cache.get(day);
        const viaApi = getCashBalanceDaySnapshot(data, 2026, 10, day, new Map([['2026:10', cache]]), {
            now
        });
        assert.equal(viaCache.balanceEnd, viaApi.balanceEnd);
        assert.equal(viaCache.totalIn, viaApi.totalIn);
        assert.equal(viaCache.totalOut, viaApi.totalOut);
    }
    const sections = buildCashBalanceMonthDaySections(data, 2026, 10, now);
    const day20 = sections.find((s) => s.day === 20);
    assert.ok(day20);
    assert.equal(day20.balanceEnd, cache.get(20).balanceEnd);
    for (const day of [5, 15, 20, 28]) {
        assert.equal(
            cache.get(day).balanceEnd,
            computeWalletSaldoThroughCivilDay(data, 2026, 10, day, { now })
        );
    }
});