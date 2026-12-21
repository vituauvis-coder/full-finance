import type { CashBalanceMonthSnapshotCache } from '../dashboard/domain/cashBalanceMonthHistory';
import type { PendingCashOutItem } from '../dashboard/types/pendingCashOut';

/** Reutilização intra-request (calendário + ledger 5.5); sem cache distribuído. */
export type FinanceCalendarReadScratch = {
    cashBalanceMonths: Map<string, CashBalanceMonthSnapshotCache>;
    pendingCashOuts?: PendingCashOutItem[];
    perf?: Record<string, number>;
};

export function createFinanceCalendarReadScratch(): FinanceCalendarReadScratch {
    return { cashBalanceMonths: new Map() };
}

export function cashBalanceMonthScratchKey(year: number, monthIndex: number): string {
    return `${year}:${monthIndex}`;
}

export function calendarReadPerfEnabled(): boolean {
    return String(process.env.FINANCE_CALENDAR_TIMING ?? '').trim() === '1';
}

export function markPerf(scratch: FinanceCalendarReadScratch | undefined, key: string, ms: number) {
    if (!calendarReadPerfEnabled() || !scratch) return;
    if (!scratch.perf) scratch.perf = {};
    scratch.perf[key] = Math.round(ms * 100) / 100;
}