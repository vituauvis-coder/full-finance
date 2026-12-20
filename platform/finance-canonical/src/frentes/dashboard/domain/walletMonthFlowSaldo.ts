import { getPeriodDateBounds, monthIndexFromPeriod, periodFromMonthIndex } from '../../../lib/period';
import type { DashboardFacets, FinanceData } from '../../../lib/types/finance';
import { loadDashboardFacetsFromStorage } from './dashboardFacetStorage';
import { confirmedNetFlowThroughCivilDay } from './confirmedCashSaldo';

function monthFlowThroughDay(year: number, monthIndex: number, now = new Date()): number {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    if (year === now.getFullYear() && monthIndex === now.getMonth()) {
        return Math.min(Math.max(1, now.getDate()), daysInMonth);
    }
    return daysInMonth;
}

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

/** Mês civil ainda não começou na data real. */
export function civilMonthIsAfter(year: number, monthIndex: number, now = new Date()): boolean {
    return year > now.getFullYear() || (year === now.getFullYear() && monthIndex > now.getMonth());
}

/** Mês civil no futuro em relação a hoje (planejamento). */
export function isFutureCivilMonth(year: number, monthIndex: number, now = new Date()): boolean {
    return civilMonthIsAfter(year, monthIndex, now);
}

/** Mês civil encerrado (só meses anteriores ao corrente na vida real). */
export function civilMonthIsClosed(year: number, monthIndex: number, now = new Date()): boolean {
    if (year < now.getFullYear()) return true;
    if (year > now.getFullYear()) return false;
    return monthIndex < now.getMonth();
}

function immediatePreviousCivilMonth(year: number, monthIndex: number) {
    if (monthIndex <= 0) return { year: year - 1, monthIndex: 11 };
    return { year, monthIndex: monthIndex - 1 };
}

export function walletMonthFlowCarryPolicyLabel(): string {
    return 'A partir de jan/2027; dez/2026 e anteriores começam sem herdado (controle novo).';
}

/**
 * Saldo herdado ao abrir o mês: fechamento confirmado dos meses anteriores já encerrados na vida real.
 * Só conta após o mês imediatamente anterior ter fechado (não antecipa dez enquanto dez ainda corre).
 */
export function walletMonthFlowCarryBeforeCivilMonth(
    data: FinanceData,
    year: number,
    monthIndex: number,
    _facets?: DashboardFacets,
    now = new Date()
): number {
    if (!walletMonthReceivesCarryFromPreviousMonth(year, monthIndex)) {
        return 0;
    }
    const prev = immediatePreviousCivilMonth(year, monthIndex);
    if (!civilMonthIsClosed(prev.year, prev.monthIndex, now)) {
        return 0;
    }
    let total = 0;
    let y = WALLET_MONTH_FLOW_CARRY_CHAIN_START.year;
    let m = WALLET_MONTH_FLOW_CARRY_CHAIN_START.monthIndex;
    while (y < year || (y === year && m < monthIndex)) {
        if (civilMonthIsAfter(y, m, now) || !civilMonthIsClosed(y, m, now)) {
            break;
        }
        total += computeWalletMonthFlowSaldoEmConta(data, y, m, _facets, now);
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
    facets?: DashboardFacets,
    now = new Date()
): number {
    void (facets ?? loadDashboardFacetsFromStorage());
    if (civilMonthIsAfter(year, monthIndex, now)) {
        return 0;
    }
    const throughDay = monthFlowThroughDay(year, monthIndex, now);
    const { saldo } = confirmedNetFlowThroughCivilDay(data, year, monthIndex, throughDay, now);
    return saldo;
}