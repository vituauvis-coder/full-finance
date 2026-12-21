import type { Movement } from '../../lib/types/finance';
import { movementDate } from '../../lib/period';
import type { ListFilter } from '../../lib/movementList';

function norm(s: string | undefined | null) {
    return String(s ?? '')
        .trim()
        .toLowerCase();
}

/** Filtros cliente preservados quando a lista base vem do contrato canônico. */
export function applyMovementListFilters(rows: Movement[], filter: ListFilter): Movement[] {
    let out = rows;
    const q = norm(filter.q);
    if (q) {
        out = out.filter((m) => {
            const hay = [m.description, m.category, m.subcategory, m.accountId]
                .map((x) => norm(String(x ?? '')))
                .join(' ');
            return hay.includes(q);
        });
    }
    if (filter.accountId) {
        const aid = String(filter.accountId);
        out = out.filter((m) => String(m.accountId ?? '') === aid);
    }
    if (filter.category) {
        const cat = norm(filter.category);
        out = out.filter((m) => norm(m.category) === cat);
    }
    if (filter.paymentStatus && filter.paymentStatus.size > 0 && filter.paymentStatus.size < 2) {
        const wantPaid = filter.paymentStatus.has('paid');
        out = out.filter((m) => Boolean(m.isPaid) === wantPaid);
    }
    if (filter.amountMin != null && Number.isFinite(filter.amountMin)) {
        out = out.filter((m) => (Number(m.amount) || 0) >= filter.amountMin!);
    }
    if (filter.amountMax != null && Number.isFinite(filter.amountMax)) {
        out = out.filter((m) => (Number(m.amount) || 0) <= filter.amountMax!);
    }
    if (filter.dateFrom) {
        const from = new Date(`${filter.dateFrom}T00:00:00`);
        out = out.filter((m) => {
            const d = movementDate(m);
            return !Number.isNaN(d.getTime()) && d >= from;
        });
    }
    if (filter.dateTo) {
        const to = new Date(`${filter.dateTo}T23:59:59`);
        out = out.filter((m) => {
            const d = movementDate(m);
            return !Number.isNaN(d.getTime()) && d <= to;
        });
    }
    return out;
}