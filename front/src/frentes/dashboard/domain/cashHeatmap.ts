import { buildDayDetailItems, buildMonthDayMap } from '@motor/dinheiro/cash-heatmap.js';
import { isPayrollLoanEstornoGain } from '../../dinheiro/domain/gainEstorno';
import { filterGainsAsIncome, gainCountsAsIncome } from '../../dinheiro/domain/gainIncome';
import { isCivilYearPeriod, monthIndexFromPeriod } from '../../../lib/period';
import { buildYearMonthMap } from '@motor/dinheiro/cash-heatmap.js';
import type { Account, ExpenseSplitRequest, Movement, UserProfile } from '../../../lib/types/finance';
import type { DayAgg, DayDetailItem } from '../types/cashHeatmap';

const MONTH_NAMES_PT = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro'
];

export type { DayAgg, DayDetailItem };

export function formatHeatmapMonthLabel(year: number, monthIndex: number) {
    return `${MONTH_NAMES_PT[monthIndex]} ${year}`;
}

export function resolveHeatmapMonth(period: string, civilYear: number, now = new Date()) {
    if (isCivilYearPeriod(period)) {
        const monthIndex = civilYear === now.getFullYear() ? now.getMonth() : 11;
        return { year: civilYear, monthIndex, yearScope: true as const };
    }
    const monthIndex = monthIndexFromPeriod(period);
    return { year: civilYear, monthIndex, yearScope: false as const };
}

export function buildYearMonthMapTyped(
    expenses: Movement[],
    gains: Movement[],
    accounts: Account[],
    year: number
): Map<number, DayAgg> {
    return buildYearMonthMap(expenses, filterGainsAsIncome(gains), accounts, year);
}

export function buildMonthDayMapTyped(
    expenses: Movement[],
    gains: Movement[],
    accounts: Account[],
    year: number,
    monthIndex: number
): Map<number, DayAgg> {
    return buildMonthDayMap(expenses, filterGainsAsIncome(gains), accounts, year, monthIndex);
}

export type BuildDayDetailOptions = {
    /** Extrato: cofrinho viagem, divisão líquida nas saídas (sem linha de reembolso de rateio). */
    extrato?: boolean;
    /** Saldo em conta: mesmas entradas do extrato no caixa, sem cofrinho viagem. */
    cashSaldo?: boolean;
    splitRequests?: ExpenseSplitRequest[] | null;
    userProfile?: UserProfile | null;
};

export function buildDayDetailItemsTyped(
    expenses: Movement[],
    gains: Movement[],
    accounts: Account[],
    year: number,
    monthIndex: number,
    day: number,
    options?: BuildDayDetailOptions
): DayDetailItem[] {
    const extrato = Boolean(options?.extrato);
    const cashSaldo = Boolean(options?.cashSaldo);
    const gainRows =
        extrato || cashSaldo
            ? (gains ?? []).filter((g) => gainCountsAsIncome(g) || isPayrollLoanEstornoGain(g))
            : filterGainsAsIncome(gains);
    const useSplits = (extrato || cashSaldo) && options?.splitRequests?.length;
    return buildDayDetailItems(expenses, gainRows, accounts, year, monthIndex, day, {
        includeCofrinhoOutflows: extrato,
        extrato,
        cashSaldo,
        splitRequests: useSplits ? options?.splitRequests : undefined,
        allExpenses: expenses,
        userProfile: options?.userProfile ?? null
    });
}