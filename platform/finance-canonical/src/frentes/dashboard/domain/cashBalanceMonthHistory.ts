import { buildMonthDayDetailItemsMap } from '@motor/dinheiro/cash-heatmap.js';
import { MONTH_NAMES } from '../../../lib/period';
import type { FinanceData } from '../../../lib/types/finance';
import type { DayDetailItem } from '../types/cashHeatmap';
import { isPayrollLoanEstornoGain } from '../../dinheiro/domain/gainEstorno';
import { gainCountsAsIncome } from '../../dinheiro/domain/gainIncome';
import { cashBalanceHistoryDayLabel } from './cashBalanceOutflowEvents';
import { isSettledCashMovement } from './confirmedCashSaldo';
import { computeWalletMonthIncomeAndOut, walletMonthFlowCarryBeforeCivilMonth } from './walletMonthFlowSaldo';
import {
    computeWalletSaldoThroughCivilDay,
    computeWalletSaldoThroughCivilDaysInMonth
} from './walletSaldoByAccount';
import type { Movement } from '../../../lib/types/finance';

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

export type CashBalanceDaySnapshot = {
    balanceEnd: number;
    totalIn: number;
    totalOut: number;
};

export type CashBalanceMonthSnapshotCache = Map<number, CashBalanceDaySnapshot>;

function gainsForCashSaldoDayDetail(gains: Movement[]): Movement[] {
    return (gains ?? []).filter((g) => gainCountsAsIncome(g) || isPayrollLoanEstornoGain(g));
}

function buildCashSaldoMonthByDay(
    data: FinanceData,
    year: number,
    monthIndex: number
): Map<number, DayDetailItem[]> {
    const expenses = data.userExpenses ?? [];
    const gains = data.userGains ?? [];
    const accounts = data.userAccounts ?? [];
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const gainRows = gainsForCashSaldoDayDetail(gains);
    return buildMonthDayDetailItemsMap(
        expenses,
        gainRows,
        accounts,
        year,
        monthIndex,
        {
            cashSaldo: true,
            allExpenses: expenses,
            userProfile: data.userProfile ?? null
        },
        Array.from({ length: daysInMonth }, (_, i) => i + 1)
    );
}

/**
 * Um mapa por dia civil — `buildMonthDayDetailItemsMap` (filtro de mês único) + saldos.
 * Mesmas regras que `buildCashBalanceMonthDaySections` / `getCashBalanceDaySnapshot`.
 */
export function buildCashBalanceMonthSnapshotCache(
    data: FinanceData,
    year: number,
    monthIndex: number,
    now = new Date(),
    byDayPrebuilt?: Map<number, DayDetailItem[]>
): CashBalanceMonthSnapshotCache {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const byDay = byDayPrebuilt ?? buildCashSaldoMonthByDay(data, year, monthIndex);
    const saldoByDay = computeWalletSaldoThroughCivilDaysInMonth(data, year, monthIndex, {
        now,
        byDay
    });

    const out: CashBalanceMonthSnapshotCache = new Map();
    for (let day = 1; day <= daysInMonth; day++) {
        const items = byDay.get(day) ?? [];
        const rows = dayRowsFromItems(items, data, year, monthIndex, day);
        let totalIn = 0;
        let totalOut = 0;
        for (const r of rows) {
            if (r.flow === 'in') totalIn += r.amount;
            else totalOut += r.amount;
        }
        out.set(day, {
            balanceEnd:
                saldoByDay.get(day) ??
                computeWalletSaldoThroughCivilDay(data, year, monthIndex, day, { now }),
            totalIn,
            totalOut
        });
    }
    return out;
}

export function getCashBalanceMonthSnapshotCached(
    data: FinanceData,
    year: number,
    monthIndex: number,
    day: number,
    monthStore?: Map<string, CashBalanceMonthSnapshotCache>,
    now = new Date()
): CashBalanceDaySnapshot {
    const key = `${year}:${monthIndex}`;
    let cache = monthStore?.get(key);
    if (!cache) {
        cache = buildCashBalanceMonthSnapshotCache(data, year, monthIndex, now);
        monthStore?.set(key, cache);
    }
    return (
        cache.get(day) ?? {
            balanceEnd: computeWalletSaldoThroughCivilDay(data, year, monthIndex, day, { now }),
            totalIn: 0,
            totalOut: 0
        }
    );
}

export function buildCashBalanceMonthDaySections(
    data: FinanceData,
    year: number,
    monthIndex: number,
    now = new Date()
): CashBalanceMonthDaySection[] {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const byDay = buildCashSaldoMonthByDay(data, year, monthIndex);
    const cache = buildCashBalanceMonthSnapshotCache(data, year, monthIndex, now, byDay);
    const sections: CashBalanceMonthDaySection[] = [];
    for (let day = daysInMonth; day >= 1; day--) {
        const items = byDay.get(day) ?? [];
        const rows = dayRowsFromItems(items, data, year, monthIndex, day);
        if (rows.length === 0) continue;
        const snap = cache.get(day)!;
        sections.push({
            day,
            dayLabel: cashBalanceHistoryDayLabel(year, monthIndex, day),
            balanceEnd: snap.balanceEnd,
            totalIn: snap.totalIn,
            totalOut: snap.totalOut,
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
    day: number,
    monthStore?: Map<string, CashBalanceMonthSnapshotCache>,
    now = new Date()
): CashBalanceDaySnapshot {
    return getCashBalanceMonthSnapshotCached(data, year, monthIndex, day, monthStore, now);
}