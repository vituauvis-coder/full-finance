#!/usr/bin/env node
/**
 * Diagnóstico: soma saídas diárias × total mensal do fluxo (sem PII no stdout por padrão).
 *
 * Uso:
 *   node --import ./platform/scripts/register-front-ts-hook.mjs platform/scripts/flux-daily-month-reconcile.mjs
 *   node --import ... platform/scripts/flux-daily-month-reconcile.mjs --json /path/export.json --period month-12 --year 2026
 *
 * Export (local, não versionar): objeto FinanceData mínimo { userAccounts, userExpenses, expenseSplitRequests }.
 */
import { readFileSync } from 'node:fs';
import { getExpenseSummaryContributionAmount } from '../../motor/dinheiro/expense-summary-amount.js';
import { movementDate, monthIndexFromPeriod } from '../finance-canonical/src/lib/period.ts';
import { expenseRowDisplayDate, filterExpensesInPeriod } from '../finance-canonical/src/lib/filterExpensesInPeriod.ts';
import { expenseListDisplayDueDate } from '@motor/dinheiro/expense-list-period.js';
import {
    fluxBreakdownForCivilPeriod,
    fluxDailyBreakdownInMonth
} from '../finance-canonical/src/frentes/dashboard/domain/fluxExpenseBreakdown.ts';
import { acceptedOutgoingSplits } from '../finance-canonical/src/frentes/dashboard/domain/splitRequestsForBalance.ts';
import { expenseListPaymentStatus } from '../finance-canonical/src/frentes/dinheiro/domain/expensePeriodListTotal.ts';
import { civilMonthKey } from '../finance-canonical/src/frentes/dinheiro/domain/expenseSummaryStats.ts';

function parseArgs(argv) {
    let jsonPath;
    let period = 'month-12';
    let civilYear = 2026;
    for (let i = 2; i < argv.length; i++) {
        if (argv[i] === '--json') jsonPath = argv[++i];
        else if (argv[i] === '--period') period = argv[++i];
        else if (argv[i] === '--year') civilYear = parseInt(argv[++i], 10);
    }
    return { jsonPath, period, civilYear };
}

function sumBreakdown(b) {
    return b.saidaFixa + b.saidaFatura + b.saidaExtra + b.saidaCofrinho;
}

function loadData(jsonPath) {
    if (jsonPath) {
        return JSON.parse(readFileSync(jsonPath, 'utf8'));
    }
    return {
        userAccounts: [{ id: 'a1', type: 'conta_corrente', name: 'Conta' }],
        userExpenses: [
            {
                id: 'inv-dez',
                amount: 138.9,
                date: '2026-11-28',
                accountId: 'a1',
                isPaid: true,
                installmentCount: 1,
                category: 'Fatura'
            }
        ],
        expenseSplitRequests: { outgoing: [], incoming: [] }
    };
}

export function reconcileFluxDailyVsMonthly(data, period, civilYear) {
    const accounts = data.userAccounts ?? [];
    const expenses = data.userExpenses ?? [];
    const splits = acceptedOutgoingSplits(data.expenseSplitRequests);
    const mi = monthIndexFromPeriod(period);
    const internalPeriod = `month-${mi}`;

    const monthly = fluxBreakdownForCivilPeriod(expenses, accounts, internalPeriod, civilYear, splits);
    const daily = fluxDailyBreakdownInMonth(expenses, accounts, internalPeriod, civilYear, splits);

    const monthlyTotal = sumBreakdown(monthly);
    const dailyTotal = daily.reduce((acc, d) => acc + sumBreakdown(d), 0);
    const delta = Math.round((monthlyTotal - dailyTotal) * 100) / 100;

    const monthKey = civilMonthKey(internalPeriod, civilYear) ?? '';
    const byId = new Map(accounts.map((a) => [a.id, a]));
    const { startDate, endDate } = (() => {
        const y = civilYear;
        const start = new Date(y, mi, 1);
        const end = new Date(y, mi + 1, 0, 23, 59, 59, 999);
        return { startDate: start, endDate: end };
    })();

    const rows = filterExpensesInPeriod(expenses, accounts, internalPeriod, civilYear, {
        paymentStatus: expenseListPaymentStatus()
    });

    const chartOnlyInMonthly = [];
    for (const m of rows) {
        const acc = m.accountId ? byId.get(String(m.accountId)) : undefined;
        const amt = getExpenseSummaryContributionAmount(m, acc, splits, expenses, monthKey);
        if (!Number.isFinite(amt) || amt <= 0) continue;

        const movement = movementDate(m).toISOString().slice(0, 10);
        const due =
            expenseListDisplayDueDate(m, acc, startDate, endDate)?.toISOString().slice(0, 10) ?? null;
        const chartDate = expenseRowDisplayDate(m, acc, internalPeriod, civilYear);
        const chartDay = chartDate.toISOString().slice(0, 10);
        const inCivilMonth = chartDate.getFullYear() === civilYear && chartDate.getMonth() === mi;

        if (!inCivilMonth) {
            chartOnlyInMonthly.push({
                id: m.id,
                amount: amt,
                movementDate: movement,
                dueDate: due,
                chartDisplayDate: chartDay,
                rule: 'competencia_lista_saidas_vs_eixo_diario_display_date'
            });
        }
    }

    return {
        period,
        civilYear,
        monthlyTotal,
        dailyTotal,
        delta,
        monthly,
        chartOnlyInMonthly,
        semantics: {
            monthly: 'fluxBreakdownForCivilPeriod → computeDashboardWalletBuckets (competência Saídas)',
            daily: 'fluxDailyBreakdownInMonth → expenseRowDisplayDate por dia civil',
            netChart: 'balancoFromFluxBreakdown não usa extras/cofrinhos no net'
        }
    };
}

const args = parseArgs(process.argv);
const data = loadData(args.jsonPath);
const report = reconcileFluxDailyVsMonthly(data, args.period, args.civilYear);
console.log(JSON.stringify(report, null, 2));