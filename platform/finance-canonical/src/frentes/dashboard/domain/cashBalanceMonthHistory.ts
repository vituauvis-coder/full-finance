import { MONTH_NAMES } from '../../../lib/period';
import type { FinanceData } from '../../../lib/types/finance';
import type { DayDetailItem } from '../types/cashHeatmap';
import { buildDayDetailItemsTyped } from './cashHeatmap';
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
    monthIncome: number;
    monthOut: number;
    monthFlowSaldo: number;
    carryBeforeMonth: number;
    balanceAtAsOf: number;
    movements: number;
};

export function computeCashBalanceMonthOverview(
    data: FinanceData,
    year: number,
    monthIndex: number,
    now = new Date()
): CashBalanceMonthOverview {
    const daySections = buildCashBalanceMonthDaySections(data, year, monthIndex, now);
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

export type CashBalanceSnapshotOpts = {
    now?: Date;
    /** Dias sem linhas liquidadas no detalhe usam saldo com `calendarWalletGains` (paridade ledger 5.5). */
    walletGains?: Movement[];
};

function dayDetailItemsForHistoryRows(
    data: FinanceData,
    year: number,
    monthIndex: number,
    day: number
): DayDetailItem[] {
    const expenses = data.userExpenses ?? [];
    const gains = data.userGains ?? [];
    const accounts = data.userAccounts ?? [];
    return buildDayDetailItemsTyped(expenses, gains, accounts, year, monthIndex, day);
}

function balanceEndForDay(
    day: number,
    hasSettledRows: boolean,
    withUserGains: Map<number, number>,
    withWalletGains: Map<number, number> | null,
    walletGains: Movement[] | undefined,
    data: FinanceData,
    year: number,
    monthIndex: number,
    now: Date
): number {
    if (hasSettledRows) {
        return (
            withUserGains.get(day) ??
            computeWalletSaldoThroughCivilDay(data, year, monthIndex, day, { now })
        );
    }
    if (withWalletGains != null && walletGains != null) {
        return (
            withWalletGains.get(day) ??
            computeWalletSaldoThroughCivilDay(data, year, monthIndex, day, {
                now,
                gainsInPeriod: walletGains
            })
        );
    }
    return (
        withUserGains.get(day) ??
        computeWalletSaldoThroughCivilDay(data, year, monthIndex, day, { now })
    );
}

/**
 * Cache mensal — paridade `buildCashBalanceMonthDaySections` (pré-1deb4e3) com saldo em passe único.
 */
export function buildCashBalanceMonthSnapshotCache(
    data: FinanceData,
    year: number,
    monthIndex: number,
    opts: CashBalanceSnapshotOpts = {}
): CashBalanceMonthSnapshotCache {
    const now = opts.now ?? new Date();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const withUserGains = computeWalletSaldoThroughCivilDaysInMonth(data, year, monthIndex, { now });
    const walletGains = opts.walletGains;
    const withWalletGains =
        walletGains != null
            ? computeWalletSaldoThroughCivilDaysInMonth(data, year, monthIndex, {
                  now,
                  gainsInPeriod: walletGains
              })
            : null;

    const out: CashBalanceMonthSnapshotCache = new Map();
    for (let day = 1; day <= daysInMonth; day++) {
        const items = dayDetailItemsForHistoryRows(data, year, monthIndex, day);
        const rows = dayRowsFromItems(items, data, year, monthIndex, day);
        let totalIn = 0;
        let totalOut = 0;
        for (const r of rows) {
            if (r.flow === 'in') totalIn += r.amount;
            else totalOut += r.amount;
        }
        const balanceEnd = balanceEndForDay(
            day,
            rows.length > 0,
            withUserGains,
            withWalletGains,
            walletGains,
            data,
            year,
            monthIndex,
            now
        );
        out.set(day, { balanceEnd, totalIn, totalOut });
    }
    return out;
}

export function getCashBalanceMonthSnapshotCached(
    data: FinanceData,
    year: number,
    monthIndex: number,
    day: number,
    monthStore?: Map<string, CashBalanceMonthSnapshotCache>,
    opts: CashBalanceSnapshotOpts = {}
): CashBalanceDaySnapshot {
    const key = `${year}:${monthIndex}`;
    const storeOptsKey = opts.walletGains ? ':wg' : '';
    const cacheKey = `${key}${storeOptsKey}`;
    let cache = monthStore?.get(cacheKey);
    if (!cache) {
        cache = buildCashBalanceMonthSnapshotCache(data, year, monthIndex, opts);
        monthStore?.set(cacheKey, cache);
    }
    const now = opts.now ?? new Date();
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
    now = new Date(),
    walletGains?: Movement[]
): CashBalanceMonthDaySection[] {
    const cache = buildCashBalanceMonthSnapshotCache(data, year, monthIndex, { now, walletGains });
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const sections: CashBalanceMonthDaySection[] = [];
    for (let day = daysInMonth; day >= 1; day--) {
        const snap = cache.get(day);
        if (!snap) continue;
        const items = dayDetailItemsForHistoryRows(data, year, monthIndex, day);
        const rows = dayRowsFromItems(items, data, year, monthIndex, day);
        if (rows.length === 0) continue;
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
    opts: CashBalanceSnapshotOpts = {}
): CashBalanceDaySnapshot {
    return getCashBalanceMonthSnapshotCached(data, year, monthIndex, day, monthStore, opts);
}