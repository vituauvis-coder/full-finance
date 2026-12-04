import { MONTH_NAMES } from '../../../lib/period';
import type { FinanceData } from '../../../lib/types/finance';
import type { DayDetailItem } from '../types/cashHeatmap';
import { buildDayDetailItemsTyped } from './cashHeatmap';
import { cashBalanceHistoryDayLabel } from './cashBalanceOutflowEvents';
import { isSettledCashMovement } from './confirmedCashSaldo';
import { computeWalletMonthIncomeAndOut, walletMonthFlowCarryBeforeCivilMonth } from './walletMonthFlowSaldo';
import { computeWalletSaldoThroughCivilDay } from './walletSaldoByAccount';

export type CashBalanceHistoryRow = {
    id: string;
    flow: 'in' | 'out';
    title: string;
    amount: number;
    account: string;
    status: string;
    kind: DayDetailItem['kind'];
};

export type CashBalanceMonthDaySection = {
    day: number;
    dayLabel: string;
    balanceEnd: number;
    totalIn: number;
    totalOut: number;
    rows: CashBalanceHistoryRow[];
};

function flowForDayItem(item: DayDetailItem): 'in' | 'out' {
    if (item.kind === 'gain') return 'in';
    if (item.kind === 'rateio' && item.rateioDirection === 'incoming') return 'in';
    return 'out';
}

function dayRowsFromItems(
    items: DayDetailItem[],
    data: FinanceData,
    year: number,
    monthIndex: number,
    day: number
): CashBalanceHistoryRow[] {
    const rows: CashBalanceHistoryRow[] = items
        .filter((item) => isSettledCashMovement(item, data, year, monthIndex, day))
        .map((item) => ({
        id: item.id,
        flow: flowForDayItem(item),
        title: item.title,
        amount: Math.abs(Number(item.amount) || 0),
        account: item.bank?.trim() || item.tag?.trim() || '—',
        status: item.status?.trim() || '—',
        kind: item.kind
    }));
    rows.sort((a, b) => {
        if (a.flow !== b.flow) return a.flow === 'out' ? -1 : 1;
        return b.amount - a.amount;
    });
    return rows;
}

export function cashBalanceHistoryMonthLabel(year: number, monthIndex: number): string {
    return `${MONTH_NAMES[monthIndex]} ${year}`;
}

export function resolveCashBalanceMonthAsOfDay(year: number, monthIndex: number, now = new Date()): number {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    if (year === now.getFullYear() && monthIndex === now.getMonth()) {
        return Math.min(Math.max(1, now.getDate()), daysInMonth);
    }
    return daysInMonth;
}

export type CashBalanceMonthOverview = {
    asOfDay: number;
    asOfDayLabel: string;
    /** Entradas no mês (regra da Carteira). */
    monthIncome: number;
    /** Saídas no mês (módulo Saídas). */
    monthOut: number;
    monthFlowSaldo: number;
    /** Saldo herdado: soma dos meses civis anteriores (mesma regra da Carteira). */
    carryBeforeMonth: number;
    /** Saldo fechado = herdado + fluxo do mês. */
    balanceAtAsOf: number;
    movements: number;
};

export function computeCashBalanceMonthOverview(
    data: FinanceData,
    year: number,
    monthIndex: number,
    now = new Date()
): CashBalanceMonthOverview {
    const daySections = buildCashBalanceMonthDaySections(data, year, monthIndex);
    let movements = 0;
    for (const section of daySections) {
        movements += section.rows.length;
    }

    const asOfDay = resolveCashBalanceMonthAsOfDay(year, monthIndex, now);
    const carryBeforeMonth = walletMonthFlowCarryBeforeCivilMonth(data, year, monthIndex);
    const month = computeWalletMonthIncomeAndOut(data, year, monthIndex);
    const balanceAtAsOf = carryBeforeMonth + month.saldo;

    return {
        asOfDay,
        asOfDayLabel: cashBalanceHistoryDayLabel(year, monthIndex, asOfDay),
        monthIncome: month.income,
        monthOut: month.totalOut,
        monthFlowSaldo: month.saldo,
        carryBeforeMonth,
        balanceAtAsOf,
        movements
    };
}

export function buildCashBalanceMonthDaySections(
    data: FinanceData,
    year: number,
    monthIndex: number
): CashBalanceMonthDaySection[] {
    const expenses = data.userExpenses ?? [];
    const gains = data.userGains ?? [];
    const accounts = data.userAccounts ?? [];
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const sections: CashBalanceMonthDaySection[] = [];

    for (let day = daysInMonth; day >= 1; day--) {
        const items = buildDayDetailItemsTyped(expenses, gains, accounts, year, monthIndex, day);
        const rows = dayRowsFromItems(items, data, year, monthIndex, day);
        if (rows.length === 0) continue;

        let totalIn = 0;
        let totalOut = 0;
        for (const r of rows) {
            if (r.flow === 'in') totalIn += r.amount;
            else totalOut += r.amount;
        }

        sections.push({
            day,
            dayLabel: cashBalanceHistoryDayLabel(year, monthIndex, day),
            balanceEnd: computeWalletSaldoThroughCivilDay(data, year, monthIndex, day),
            totalIn,
            totalOut,
            rows
        });
    }

    return sections;
}

/** Totais efetivados no caixa e saldo acumulado ao fim do dia (regra «Saldo em conta»). */
export function getCashBalanceDaySnapshot(
    data: FinanceData,
    year: number,
    monthIndex: number,
    day: number
): { balanceEnd: number; totalIn: number; totalOut: number } {
    const sections = buildCashBalanceMonthDaySections(data, year, monthIndex);
    const section = sections.find((s) => s.day === day);
    if (section) {
        return {
            balanceEnd: section.balanceEnd,
            totalIn: section.totalIn,
            totalOut: section.totalOut
        };
    }
    return {
        balanceEnd: computeWalletSaldoThroughCivilDay(data, year, monthIndex, day),
        totalIn: 0,
        totalOut: 0
    };
}