import { getPeriodDateBounds, monthIndexFromPeriod, periodFromMonthIndex } from '../../../lib/period';
import type { DashboardFacets, FinanceData } from '../../../lib/types/finance';
import { loadDashboardFacetsFromStorage } from './dashboardFacetStorage';
import { confirmedNetFlowThroughCivilDay } from './confirmedCashSaldo';

/**
 * Herdado do mês anterior vale a partir de jan/2027 (dez/2026 fecha sem levar saldo ao mês seguinte).
 * Meses até dez/2026 inclusive começam o saldo do mês do zero no caixa.
 */
export const WALLET_MONTH_FLOW_CARRY_FROM = { year: 2027, monthIndex: 0 } as const;

const WALLET_MONTH_FLOW_CARRY_CHAIN_START = { year: 2026, monthIndex: 11 } as const;

export function walletMonthReceivesCarryFromPreviousMonth(year: number, monthIndex: number): boolean {
    const anchor = WALLET_MONTH_FLOW_CARRY_FROM;
    return year > anchor.year || (year === anchor.year && monthIndex >= anchor.monthIndex);
}

export function walletMonthFlowCarryPolicyLabel(): string {
    return 'A partir de jan/2027; dez/2026 e anteriores começam sem herdado (controle novo).';
}

/**
 * Saldo herdado ao abrir o mês: soma dos fechamentos mensais confirmados (entradas − saídas pagas/recebidas).
 */
export function walletMonthFlowCarryBeforeCivilMonth(
    data: FinanceData,
    year: number,
    monthIndex: number,
    _facets?: DashboardFacets
): number {
    if (!walletMonthReceivesCarryFromPreviousMonth(year, monthIndex)) {
        return 0;
    }
    let total = 0;
    let y = WALLET_MONTH_FLOW_CARRY_CHAIN_START.year;
    let m = WALLET_MONTH_FLOW_CARRY_CHAIN_START.monthIndex;
    while (y < year || (y === year && m < monthIndex)) {
        total += computeWalletMonthFlowSaldoEmConta(data, y, m);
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
    _facets?: DashboardFacets,
    throughDay?: number
): { income: number; totalOut: number; saldo: number } {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const day = throughDay == null ? daysInMonth : Math.min(daysInMonth, Math.max(1, throughDay));
    return confirmedNetFlowThroughCivilDay(data, year, monthIndex, day);
}

/** Saldo em conta até o fim do dia civil: herdado + fluxo confirmado no mês. */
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

/** Saldo em conta do mês civil: só entradas recebidas − saídas confirmadas no caixa. */
export function computeWalletMonthFlowSaldoEmContaForPeriod(
    data: FinanceData,
    period: string,
    civilYear: number,
    _facets?: DashboardFacets
): number {
    const monthIndex = monthIndexFromPeriod(period);
    if (monthIndex >= 0) {
        return computeWalletMonthFlowSaldoEmConta(data, civilYear, monthIndex);
    }
    const { startDate, endDate } = getPeriodDateBounds(period, civilYear);
    let total = 0;
    let y = startDate.getFullYear();
    let m = startDate.getMonth();
    const endY = endDate.getFullYear();
    const endM = endDate.getMonth();
    while (y < endY || (y === endY && m <= endM)) {
        total += computeWalletMonthFlowSaldoEmConta(data, y, m);
        m += 1;
        if (m > 11) {
            m = 0;
            y += 1;
        }
    }
    return total;
}

export function computeWalletMonthFlowSaldoEmConta(
    data: FinanceData,
    year: number,
    monthIndex: number,
    facets?: DashboardFacets
): number {
    const f = facets ?? loadDashboardFacetsFromStorage();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const { saldo } = confirmedNetFlowThroughCivilDay(data, year, monthIndex, daysInMonth);
    void f;
    return saldo;
}