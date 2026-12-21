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

/**
 * Recorte diário no fluxo mensal. Omitido = mês civil **inteiro** (paridade web — sem corte em “hoje”).
 * `throughDay` explícito recorta labels e séries em 1..N.
 */
export function parseFluxReadThroughDay(
    scope: FluxReadScope,
    raw: unknown,
    civilYear: number,
    monthIndex: number
): number | undefined {
    if (scope !== 'month') return undefined;
    const daysInMonth = daysInCivilMonth(civilYear, monthIndex);
    if (raw == null || raw === '') {
        return daysInMonth;
    }
    const d = parseInt(String(raw), 10);
    if (!Number.isFinite(d) || d < 1 || d > 31) {
        throw new Error('throughDay inválido');
    }
    if (d > daysInMonth) {
        throw new Error('throughDay inválido para o mês civil');
    }
    return d;
}

export function assertFluxBalanceSeriesScope(scope: FluxReadScope, includeBalanceSeries: boolean) {
    if (includeBalanceSeries && scope !== 'year') {
        throw new Error('includeBalanceSeries só é válido com scope=year');
    }
}

export type FluxReadQueryInput = {
    scope?: unknown;
    civilYear?: unknown;
    period?: unknown;
    throughDay?: unknown;
    includeBalanceSeries?: unknown;
};

/** Valida query HTTP e devolve params do builder (sem I/O). */
export function buildFluxReadParamsFromQuery(
    query: FluxReadQueryInput,
    now = new Date()
): BuildFinanceFluxReadParams {
    const scope = parseFluxReadScope(query.scope);
    const civilYear = parseFluxReadCivilYear(query.civilYear, now.getFullYear());
    const includeBalanceSeries = parseIncludeBalanceSeries(query.includeBalanceSeries);
    assertFluxBalanceSeriesScope(scope, includeBalanceSeries);

    let period: string | undefined;
    let monthIndex = now.getMonth();
    if (scope === 'month') {
        const civil = parseFluxReadCivilPeriod(scope, query.period);
        if (!civil) {
            throw new Error('period obrigatório para scope=month (month-1 … month-12)');
        }
        period = civil.externalPeriod;
        monthIndex = civil.monthIndex;
    }

    let throughDay: number | undefined;
    if (scope === 'month' && query.throughDay != null && String(query.throughDay).trim() !== '') {
        throughDay = parseFluxReadThroughDay(scope, query.throughDay, civilYear, monthIndex);
    }

    return {
        scope,
        civilYear,
        period,
        throughDay,
        includeBalanceSeries
    };
}

export function parseIncludeBalanceSeries(raw: unknown): boolean {
    const s = String(raw ?? '').trim().toLowerCase();
    return s === '1' || s === 'true' || s === 'yes';
}