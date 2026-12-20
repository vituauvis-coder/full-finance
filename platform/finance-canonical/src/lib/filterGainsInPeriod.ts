import { buildSyntheticExpectedSplitGainsRows } from '@motor/dinheiro/expected-split-gain-rows.js';
import {
    filterGainRowsForCivilYear,
    filterGainRowsForListPeriod,
    gainListDisplayLabelDate
} from '@motor/dinheiro/gain-list-period.js';
import type { Account, ExpenseSplitRequest, Movement } from './types/finance';
import { getPeriodDateBounds, isAllYearsPeriod, isCivilYearPeriod, movementDate } from './period';
import type { ListFilter } from './movementList';
import { expandAccountFilterIds } from './movementListAccountFilter';

const ALL_YEARS_LIST_START = new Date(1900, 0, 1, 0, 0, 0, 0);
const ALL_YEARS_LIST_END = new Date(2099, 11, 31, 23, 59, 59, 999);

const gainsInPeriodCache = new WeakMap<Movement[], Map<string, Movement[]>>();

function gainsInPeriodCacheKey(period: string, civilYear: number, filter: ListFilter) {
    const ps = filter.paymentStatus ? [...filter.paymentStatus].sort().join(',') : '';
    return `${period}|${civilYear}|${filter.q ?? ''}|${filter.category ?? ''}|${filter.accountId ?? ''}|${ps}|${filter.dateFrom ?? ''}|${filter.dateTo ?? ''}`;
}

function matchesSearch(m: Movement, q: string) {
    if (!q.trim()) return true;
    const hay = `${m.description ?? ''} ${m.category ?? ''} ${m.subcategory ?? ''}`.toLowerCase();
    return hay.includes(q.trim().toLowerCase());
}

function matchesPaymentStatus(m: Movement, set?: Set<'paid' | 'unpaid'>) {
    if (!set || set.size === 0) return true;
    const paid = m.isPaid !== false;
    if (set.has('paid') && paid) return true;
    if (set.has('unpaid') && !paid) return true;
    return false;
}

function mergeSyntheticGains(
    periodScoped: Movement[],
    synthetics: Movement[]
): Movement[] {
    if (!synthetics.length) return periodScoped;
    const ids = new Set(periodScoped.map((t) => String(t.id)));
    const add = synthetics.filter((r) => !ids.has(String(r.id)));
    return add.length ? [...periodScoped, ...add] : periodScoped;
}

export function gainRowDisplayDate(m: Movement, period: string, civilYear: number) {
    const { startDate, endDate } = isAllYearsPeriod(period)
        ? { startDate: ALL_YEARS_LIST_START, endDate: ALL_YEARS_LIST_END }
        : getPeriodDateBounds(period, civilYear);
    const label = gainListDisplayLabelDate(m, startDate, endDate);
    if (label && !Number.isNaN(label.getTime())) return label;
    return movementDate(m);
}

export type GainsInPeriodContext = {
    expenses?: Movement[];
    accounts: Account[];
    outgoingSplits?: ExpenseSplitRequest[];
};

/**
 * Lista de entradas no período civil, com projeção de séries mensais e expectativas de rateio.
 */
export function filterGainsInPeriod(
    rows: Movement[],
    period: string,
    civilYear: number,
    filter: ListFilter = {},
    ctx: GainsInPeriodContext
) {
    const key = gainsInPeriodCacheKey(period, civilYear, filter);
    let byKey = gainsInPeriodCache.get(rows);
    if (!byKey) {
        byKey = new Map();
        gainsInPeriodCache.set(rows, byKey);
    }
    const cached = byKey.get(key);
    if (cached) return cached;

    const allYears = isAllYearsPeriod(period);
    const { startDate, endDate } = allYears
        ? { startDate: ALL_YEARS_LIST_START, endDate: ALL_YEARS_LIST_END }
        : getPeriodDateBounds(period, civilYear);
    const accountFilterIds = filter.accountId ? expandAccountFilterIds(filter.accountId, ctx.accounts) : null;
    const useDrawerDates = Boolean(filter.dateFrom || filter.dateTo);

    const periodScoped =
        allYears && !useDrawerDates
            ? rows
            : isCivilYearPeriod(period) && !useDrawerDates
              ? (filterGainRowsForCivilYear(rows, civilYear) as Movement[])
              : filterGainRowsForListPeriod(rows, startDate, endDate, {
                    dateFrom: filter.dateFrom,
                    dateTo: filter.dateTo
                });

  const synthetics =
        useDrawerDates || allYears
            ? []
            : (buildSyntheticExpectedSplitGainsRows(
                  period,
                  new Date(),
                  ctx.expenses ?? [],
                  ctx.accounts,
                  ctx.outgoingSplits ?? [],
                  rows,
                  civilYear
              ) as Movement[]);

    const merged = mergeSyntheticGains(periodScoped, synthetics);

    const result = merged
        .filter((m) => {
            if (accountFilterIds && !accountFilterIds.has(String(m.accountId ?? ''))) return false;
            if (filter.category && (m.category || '') !== filter.category) return false;
            const amt = Number(m.amount) || 0;
            if (filter.amountMin != null && Number.isFinite(filter.amountMin) && amt < filter.amountMin)
                return false;
            if (filter.amountMax != null && Number.isFinite(filter.amountMax) && amt > filter.amountMax)
                return false;
            if (!matchesSearch(m, filter.q ?? '')) return false;
            if (!matchesPaymentStatus(m, filter.paymentStatus)) return false;
            return true;
        })
        .sort((a, b) => gainRowDisplayDate(b, period, civilYear).getTime() - gainRowDisplayDate(a, period, civilYear).getTime());
    byKey.set(key, result);
    return result;
}