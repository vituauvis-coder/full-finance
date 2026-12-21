import type { ListFilter } from '../../lib/movementList';

/** Filtros que alteram totais/chips — devem usar agregação local, não KPIs brutos do contrato. */
export function movementListFiltersAffectSummary(filter: ListFilter): boolean {
    if (String(filter.q ?? '').trim()) return true;
    if (filter.accountId) return true;
    if (filter.category) return true;
    if (filter.amountMin != null && Number.isFinite(filter.amountMin)) return true;
    if (filter.amountMax != null && Number.isFinite(filter.amountMax)) return true;
    if (filter.dateFrom?.trim() || filter.dateTo?.trim()) return true;
    if (filter.paymentStatus && filter.paymentStatus.size === 1) return true;
    return false;
}