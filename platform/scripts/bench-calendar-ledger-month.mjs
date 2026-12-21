/**
 * Benchmark calendar/read-only + includeLedger (sintético, sem PII).
 * Uso: npm run build:finance-canonical && node platform/scripts/bench-calendar-ledger-month.mjs
 */
import { performance } from 'node:perf_hooks';
import { buildFinanceCalendarReadPresentation } from '../dist/finance-canonical/index.mjs';

function baseData(nExpenses, monthBias = 10) {
    const accounts = [
        {
            id: 'a1',
            name: 'Conta',
            type: 'conta_corrente',
            balance: 50_000,
            initialBalance: 50_000,
            isPrimaryCash: true
        },
        {
            id: 'cc1',
            name: 'Cartão',
            type: 'cartao_credito',
            linkedAccountId: 'a1',
            limit: 10_000,
            closeDay: 3,
            dueDay: 10
        }
    ];
    const userExpenses = Array.from({ length: nExpenses }, (_, i) => {
        const mi = i % 4 === 0 ? monthBias : i % 12;
        const day = (i % 28) + 1;
        return {
            id: `e${i}`,
            amount: 20 + (i % 80),
            date: `2026-${String(mi + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
            accountId: i % 5 === 0 ? 'cc1' : 'a1',
            isPaid: i % 4 !== 0,
            installmentCount: i % 7 === 0 ? 6 : 1,
            recurringMonthly: i % 11 === 0,
            description: `Synth ${i}`
        };
    });
    return {
        userProfile: { id: 'bench', currency: 'BRL', financePreferences: {} },
        userAccounts: accounts,
        userExpenses,
        userGains: [
            {
                id: 'sal',
                amount: 8000,
                date: '2026-12-01',
                accountId: 'a1',
                isPaid: true,
                category: 'Salário'
            }
        ],
        userCategories: { expenses: [], gains: [] },
        expenseSplitRequests: { outgoing: [], incoming: [] },
        cofrinhoBuckets: [],
        cofrinhoApplications: [],
        cofrinhoMonthlyBalances: []
    };
}

function benchMonth(n, throughDay = 30) {
    const data = baseData(n, 10);
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const params = {
        period: 'month-11',
        civilYear: 2026,
        throughDay,
        includeLedger: true,
        ledgerScope: 'month'
    };
    buildFinanceCalendarReadPresentation(data, { ...params, now });
    const t0 = performance.now();
    const pres = buildFinanceCalendarReadPresentation(data, { ...params, now });
    const ms = performance.now() - t0;
  const bytes = JSON.stringify(pres).length;
    return {
        n,
        ms: Math.round(ms),
        bytes,
        lines: pres.ledger?.lines?.length ?? 0,
        dayBalances: pres.ledger?.dayBalances?.length ?? 0,
        perf: pres.meta?.perf ?? null
    };
}

const sizes = [100, 500, 800, 2500, 5000];
console.log('benchmark month-11 includeLedger throughDay=30');
for (const n of sizes) {
    console.log(JSON.stringify(benchMonth(n)));
}