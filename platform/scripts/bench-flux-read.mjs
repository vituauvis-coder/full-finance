#!/usr/bin/env node
/**
 * Benchmark flux/read-only (sintético, sem PII).
 * Uso: node platform/scripts/bench-flux-read.mjs
 */
import { performance } from 'node:perf_hooks';
import { buildFinanceFluxReadPresentation } from '../dist/finance-canonical/index.mjs';

const NOW = new Date(2026, 11, 20, 12, 0, 0, 0);

function synthExpenses(n) {
    const rows = [];
    for (let i = 0; i < n; i++) {
        rows.push({
            id: `e-${i}`,
            amount: 10 + (i % 50),
            date: `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
            isPaid: i % 3 !== 0,
            accountId: 'a1',
            isFixed: i % 5 === 0,
            installmentCount: 1
        });
    }
    return rows;
}

function baseData(expenseCount) {
    return {
        userProfile: { id: 'u1', currency: 'BRL', financePreferences: {} },
        userAccounts: [
            {
                id: 'a1',
                name: 'Conta',
                type: 'conta_corrente',
                balance: 10000,
                initialBalance: 10000,
                isPrimaryCash: true
            }
        ],
        userExpenses: synthExpenses(expenseCount),
        userGains: [
            { id: 'g1', amount: 5000, date: '2026-01-01', isPaid: true, accountId: 'a1' },
            { id: 'g2', amount: 5000, date: '2026-06-01', isPaid: true, accountId: 'a1' }
        ],
        userCategories: { expenses: [], gains: [] },
        expenseSplitRequests: { outgoing: [], incoming: [] },
        cofrinhoBuckets: [],
        cofrinhoApplications: [],
        cofrinhoMonthlyBalances: []
    };
}

async function bench(label, fn) {
    fn();
    await fn();
    const t0 = performance.now();
    await fn();
    const ms = performance.now() - t0;
    console.log(`${label}: ${ms.toFixed(1)} ms`);
    return ms;
}

for (const n of [100, 500, 2000]) {
    const data = baseData(n);
    console.log(`\nexpenses=${n}`);
    await bench('  year (sem balance)', () =>
        buildFinanceFluxReadPresentation(data, { scope: 'year', civilYear: 2026, now: NOW })
    );
    await bench('  year + includeBalanceSeries', () =>
        buildFinanceFluxReadPresentation(data, {
            scope: 'year',
            civilYear: 2026,
            includeBalanceSeries: true,
            now: NOW
        })
    );
    await bench('  month-12 daily', () =>
        buildFinanceFluxReadPresentation(data, {
            scope: 'month',
            civilYear: 2026,
            period: 'month-12',
            throughDay: 20,
            now: NOW
        })
    );
}