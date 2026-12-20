import type { DashboardFacets } from '../../../lib/types/finance';

export const REPORTS_DASHBOARD_FLOW_FACETS_KEY = 'reports.dashboard.flowFacetKeys';

/** Facetas padrão do painel (sem leitura de localStorage — seguro em Node). */
export const DEFAULT_DASHBOARD_FACETS: DashboardFacets = {
    gains: new Set(['paid', 'unpaid']),
    expenses: new Set(['paid', 'unpaid'])
};