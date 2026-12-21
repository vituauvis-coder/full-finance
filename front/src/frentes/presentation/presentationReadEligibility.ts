import { DEFAULT_DASHBOARD_FACETS } from '../dashboard/domain/dashboardFacetStorage';
import type { DashboardFacets } from '../../lib/types/finance';
import { ALL_YEARS_PERIOD, CIVIL_YEAR_PERIOD, isAllYearsPeriod, isCivilYearPeriod } from '../../lib/period';

function facetsEqualDefault(facets: DashboardFacets): boolean {
    const g = [...facets.gains].sort().join(',');
    const e = [...facets.expenses].sort().join(',');
    const dg = [...DEFAULT_DASHBOARD_FACETS.gains].sort().join(',');
    const de = [...DEFAULT_DASHBOARD_FACETS.expenses].sort().join(',');
    return g === dg && e === de;
}

/** Lacuna contratual: facetas do painel e filtro por categoria não estão no query da API v2. */
export function dashboardPresentationKpisEligible(
    period: string,
    facets: DashboardFacets,
    expenseCategories: ReadonlySet<string> | undefined
): boolean {
    if (isAllYearsPeriod(period) || isCivilYearPeriod(period) || period === CIVIL_YEAR_PERIOD || period === ALL_YEARS_PERIOD) {
        return false;
    }
    if (!/^month-\d{1,2}$/.test(period)) return false;
    if (!facetsEqualDefault(facets)) return false;
    if (expenseCategories && expenseCategories.size > 0) return false;
    return true;
}

export type MovementDrawerFilters = {
    accountId?: string;
    category?: string;
    dateFrom?: string;
    dateTo?: string;
    amountMin?: number | null;
    amountMax?: number | null;
};

export function movementListPresentationEligible(
    period: string,
    opts: {
        dateManual?: boolean;
        drawer?: MovementDrawerFilters;
        searchQ?: string;
    }
): boolean {
    if (isAllYearsPeriod(period) || isCivilYearPeriod(period)) return false;
    if (!/^month-\d{1,2}$/.test(period)) return false;
    if (opts.dateManual) return false;
    const d = opts.drawer;
    if (d?.dateFrom?.trim() || d?.dateTo?.trim()) return false;
    return true;
}

/** throughDay omitido em meses fechados = mês civil inteiro. */
export function resolvePresentationThroughDay(period: string, civilYear: number): number | undefined {
    if (!/^month-\d{1,2}$/.test(period)) return undefined;
    const m = parseInt(period.slice(6), 10);
    if (!Number.isFinite(m) || m < 1 || m > 12) return undefined;
    const now = new Date();
    const monthIndex = m - 1;
    if (civilYear === now.getFullYear() && monthIndex === now.getMonth()) {
        return now.getDate();
    }
    return undefined;
}