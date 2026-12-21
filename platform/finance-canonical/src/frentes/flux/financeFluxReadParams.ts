import { daysInCivilMonth } from '../presentation/canonicalPeriod';
import { parseCanonicalCivilPeriod } from '../presentation/canonicalPeriod';

export type FluxReadScope = 'year' | 'month';

export type BuildFinanceFluxReadParams = {
    scope: FluxReadScope;
    civilYear: number;
    /** `month-0` … `month-11` quando scope=month */
    period?: string;
    throughDay?: number;
    includeBalanceSeries?: boolean;
    now?: Date;
};

export function parseFluxReadScope(raw: unknown): FluxReadScope {
    const s = String(raw ?? 'year').trim().toLowerCase();
    if (s === 'month' || s === 'year') return s;
    throw new Error('scope inválido (use year | month)');
}

export function parseFluxReadCivilYear(raw: unknown, fallbackYear: number): number {
    const y = raw == null || raw === '' ? fallbackYear : parseInt(String(raw), 10);
    if (!Number.isFinite(y) || y < 1970 || y > 2100) {
        throw new Error('civilYear inválido');
    }
    return y;
}

export function parseFluxReadCivilPeriod(scope: FluxReadScope, raw: unknown) {
    if (scope === 'year') return null;
    const civil = parseCanonicalCivilPeriod(String(raw ?? '').trim());
    if (!civil) {
        throw new Error('period obrigatório para scope=month (month-1 … month-12)');
    }
    return civil;
}

export function parseFluxReadThroughDay(
    scope: FluxReadScope,
    raw: unknown,
    civilYear: number,
    monthIndex: number,
    now = new Date()
): number {
    if (scope === 'year') {
        if (raw == null || raw === '') {
            return Math.min(Math.max(1, now.getDate()), daysInCivilMonth(civilYear, now.getMonth()));
        }
    }
    const daysInMonth = daysInCivilMonth(civilYear, monthIndex);
    if (raw == null || raw === '') {
        if (civilYear === now.getFullYear() && monthIndex === now.getMonth()) {
            return Math.min(Math.max(1, now.getDate()), daysInMonth);
        }
        return daysInMonth;
    }
    const d = parseInt(String(raw), 10);
    if (!Number.isFinite(d) || d < 1 || d > 31) {
        throw new Error('throughDay inválido');
    }
    return Math.min(d, daysInMonth);
}

export function parseIncludeBalanceSeries(raw: unknown): boolean {
    const s = String(raw ?? '').trim().toLowerCase();
    return s === '1' || s === 'true' || s === 'yes';
}