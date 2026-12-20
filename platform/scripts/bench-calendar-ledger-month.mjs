/**
 * Diagnóstico de performance — calendar/read-only + includeLedger (sem PII).
 * Uso: npm run build:finance-canonical && node platform/scripts/bench-calendar-ledger-month.mjs
 */
import { performance } from 'node:perf_hooks';
import { buildFinanceCalendarReadPresentation } from '../dist/finance-canonical/index.mjs';

function baseData(nExpenses, monthBias = 11) {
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
        const mi = i % 3 === 0 ? monthBias : (i % 12);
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

function bench(label, data, period, civilYear, throughDay) {
    const now = new Date(2026, 11, 20, 12, 0, 0, 0);
    const warmup = buildFinanceCalendarReadPresentation(data, {
        period,
        civilYear,
        throughDay,
        includeLedger: true,
        ledgerScope: 'month'
    });
    void warmup;
    const t0 = performance.now();
    const pres = buildFinanceCalendarReadPresentation(data, {
        period,
        civilYear,
        throughDay,
        includeLedger: true,
        ledgerScope: 'month'
    });
    const ms = performance.now() - t0;
    const bytes = JSON.stringify(pres).length;
    const lines = pres.ledger?.lines?.length ?? 0;
    const dayBal = pres.ledger?.dayBalances?.length ?? 0;
    console.log(
        JSON.stringify({ label, period, throughDay, ms: Math.round(ms), bytes, lines, dayBalances: dayBal })
    );
}

const n = Number(process.env.BENCH_N || 800);
const data = baseData(n, 10);
bench(`synth n=${n} month-11 throughDay=30`, data, 'month-11', 2026, 30);
bench(`synth n=${n} month-12 throughDay=20`, data, 'month-12', 2026, 20);
{
    const t0 = performance.now();
    buildFinanceCalendarReadPresentation(data, {
        period: 'month-11',
        civilYear: 2026,
        throughDay: 30
    });
    console.log(
        JSON.stringify({
            label: `synth n=${n} month-11 calendário sem includeLedger`,
            ms: Math.round(performance.now() - t0)
        })
    );
}