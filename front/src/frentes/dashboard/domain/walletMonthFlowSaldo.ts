import { gainMatchesDashboardFacet } from '../../../lib/dashboardExpenseFacets';
import { expenseRowDisplayDate, filterExpensesInPeriod } from '../../../lib/filterExpensesInPeriod';
import { getPeriodDateBounds, periodFromMonthIndex } from '../../../lib/period';
import type { DashboardFacets, FinanceData } from '../../../lib/types/finance';
import { aggregateExpenseTotals, civilMonthKey } from '../../dinheiro/domain/expenseSummaryStats';
import {
    expenseListPaymentStatus
} from '../../dinheiro/domain/expensePeriodListTotal';
import { acceptedOutgoingSplits } from './splitRequestsForBalance';
import { loadDashboardFacetsFromStorage } from './dashboardFacetStorage';
import { computeMonthWalletFlowTotals, monthFlowSaldoEmConta } from './monthWalletFlow';
import { sumInPeriod } from './periodTotals';
import { gainsWithSyntheticExpectedSplits } from './syntheticSplitGains';
import { gainCountsAsIncome } from '../../dinheiro/domain/gainIncome';

function endOfCivilDay(year: number, monthIndex: number, day: number): Date {
    return new Date(year, monthIndex, day, 23, 59, 59, 999);
}

/**
 * Herdado do mês anterior vale a partir de dez/2026 (nov/2026 fecha “do zero”, sem cadeia antiga).
 * Meses anteriores a dez/2026 não recebem herdado.
 */
export const WALLET_MONTH_FLOW_CARRY_FROM = { year: 2026, monthIndex: 11 } as const;

const WALLET_MONTH_FLOW_CARRY_CHAIN_START = { year: 2026, monthIndex: 10 } as const;

export function walletMonthReceivesCarryFromPreviousMonth(year: number, monthIndex: number): boolean {
    const anchor = WALLET_MONTH_FLOW_CARRY_FROM;
    return year > anchor.year || (year === anchor.year && monthIndex >= anchor.monthIndex);
}

export function walletMonthFlowCarryPolicyLabel(): string {
    return 'A partir de dez/2026; nov/2026 e anteriores começam sem herdado (controle novo).';
}

function sumWalletIncomeInRange(
    data: FinanceData,
    period: string,
    civilYear: number,
    start: Date,
    end: Date,
    facets: DashboardFacets
): number {
    if (facets.gains.size === 0) return 0;
    const gainsForIncome = gainsWithSyntheticExpectedSplits({
        period,
        civilYear,
        gains: data.userGains ?? [],
        expenses: data.userExpenses ?? [],
        accounts: data.userAccounts,
        splitBundle: data.expenseSplitRequests
    });
    return sumInPeriod(gainsForIncome, start, end, (g) => {
        if (!gainCountsAsIncome(g)) return false;
        return gainMatchesDashboardFacet(g, facets.gains);
    });
}

function totalSaidasListInCivilRange(
    data: FinanceData,
    year: number,
    monthIndex: number,
    rangeEnd: Date
): number {
    const period = periodFromMonthIndex(monthIndex);
    const accounts = data.userAccounts ?? [];
    const paymentStatus = expenseListPaymentStatus();
    const rows = filterExpensesInPeriod(data.userExpenses ?? [], accounts, period, year, { paymentStatus });
    const byId = new Map(accounts.map((a) => [String(a.id), a] as const));
    const filtered = rows.filter((m) => {
        const acc = m.accountId ? byId.get(String(m.accountId)) : undefined;
        const d = expenseRowDisplayDate(m, acc, period, year);
        return d.getTime() <= rangeEnd.getTime();
    });
    const monthKey = civilMonthKey(period, year) ?? '';
    const splits = acceptedOutgoingSplits(data.expenseSplitRequests);
    return aggregateExpenseTotals(filtered, accounts, {
        splitRequests: splits,
        allUserExpenses: data.userExpenses ?? [],
        monthKey
    }).total;
}

/**
 * Saldo herdado ao abrir o mês: soma dos fechamentos mensais (entradas − saídas) desde nov/2026,
 * só para meses a partir de dez/2026. Antes disso, 0.
 */
export function walletMonthFlowCarryBeforeCivilMonth(
    data: FinanceData,
    year: number,
    monthIndex: number,
    facets?: DashboardFacets
): number {
    if (!walletMonthReceivesCarryFromPreviousMonth(year, monthIndex)) {
        return 0;
    }
    const f = facets ?? loadDashboardFacetsFromStorage();
    let total = 0;
    let y = WALLET_MONTH_FLOW_CARRY_CHAIN_START.year;
    let m = WALLET_MONTH_FLOW_CARRY_CHAIN_START.monthIndex;
    while (y < year || (y === year && m < monthIndex)) {
        total += computeWalletMonthFlowSaldoEmConta(data, y, m, f);
        m += 1;
        if (m > 11) {
            m = 0;
            y += 1;
        }
    }
    return total;
}

export function computeWalletMonthIncomeAndOut(
    data: FinanceData,
    year: number,
    monthIndex: number,
    facets?: DashboardFacets,
    throughDay?: number
): { income: number; totalOut: number; saldo: number } {
    const f = facets ?? loadDashboardFacetsFromStorage();
    const period = periodFromMonthIndex(monthIndex);
    const start = new Date(year, monthIndex, 1, 0, 0, 0, 0);
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const day = throughDay == null ? daysInMonth : Math.min(daysInMonth, Math.max(1, throughDay));
    const end = endOfCivilDay(year, monthIndex, day);
    const flow = computeMonthWalletFlowTotals(
        data.userExpenses ?? [],
        data.userAccounts,
        period,
        year,
        data.expenseSplitRequests
    );

    if (throughDay == null || day >= daysInMonth) {
        const monthEnd = endOfCivilDay(year, monthIndex, daysInMonth);
        const income = sumWalletIncomeInRange(data, period, year, start, monthEnd, f);
        const saldo = computeWalletMonthFlowSaldoEmConta(data, year, monthIndex, f);
        return { income, totalOut: flow.totalOut, saldo };
    }

    const income = sumWalletIncomeInRange(data, period, year, start, end, f);
    const totalOut = totalSaidasListInCivilRange(data, year, monthIndex, end);
    return { income, totalOut, saldo: income - totalOut };
}

/** Saldo em conta na regra da Carteira até o fim do dia civil (carry + mês parcial). */
export function computeWalletMonthFlowSaldoThroughCivilDay(
    data: FinanceData,
    year: number,
    monthIndex: number,
    day: number,
    facets?: DashboardFacets
): number {
    const carry = walletMonthFlowCarryBeforeCivilMonth(data, year, monthIndex, facets);
    const { saldo } = computeWalletMonthIncomeAndOut(data, year, monthIndex, facets, day);
    return carry + saldo;
}

/** Saldo em conta do mês: balanço − outras despesas (extras/cofrinhos), regra da Carteira. */
export function computeWalletMonthFlowSaldoEmContaForPeriod(
    data: FinanceData,
    period: string,
    civilYear: number,
    facets?: DashboardFacets
): number {
    const f = facets ?? loadDashboardFacetsFromStorage();
    const { startDate, endDate } = getPeriodDateBounds(period, civilYear);
    let income = 0;
    if (f.gains.size > 0) {
        const gainsForIncome = gainsWithSyntheticExpectedSplits({
            period,
            civilYear,
            gains: data.userGains ?? [],
            expenses: data.userExpenses ?? [],
            accounts: data.userAccounts,
            splitBundle: data.expenseSplitRequests
        });
        income = sumInPeriod(gainsForIncome, startDate, endDate, (g) => {
            if (!gainCountsAsIncome(g)) return false;
            return gainMatchesDashboardFacet(g, f.gains);
        });
    }
    const flow = computeMonthWalletFlowTotals(
        data.userExpenses ?? [],
        data.userAccounts,
        period,
        civilYear,
        data.expenseSplitRequests
    );
    return monthFlowSaldoEmConta(income, flow);
}

export function computeWalletMonthFlowSaldoEmConta(
    data: FinanceData,
    year: number,
    monthIndex: number,
    facets?: DashboardFacets
): number {
    const period = periodFromMonthIndex(monthIndex);
    return computeWalletMonthFlowSaldoEmContaForPeriod(data, period, year, facets);
}