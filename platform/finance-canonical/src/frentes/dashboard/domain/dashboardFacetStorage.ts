import type { DashboardFacets } from '../../../lib/types/finance';
import { DEFAULT_DASHBOARD_FACETS, REPORTS_DASHBOARD_FLOW_FACETS_KEY } from './dashboardFacetDefaults';

export { DEFAULT_DASHBOARD_FACETS, REPORTS_DASHBOARD_FLOW_FACETS_KEY };

/** Node / canônico: facetas padrão (sem localStorage). */
export function loadDashboardFacetsFromStorage(): DashboardFacets {
    return {
        gains: new Set(DEFAULT_DASHBOARD_FACETS.gains),
        expenses: new Set(DEFAULT_DASHBOARD_FACETS.expenses)
    };
}

export function persistDashboardFacets(_facets: DashboardFacets) {
    /* no-op fora do navegador */
}