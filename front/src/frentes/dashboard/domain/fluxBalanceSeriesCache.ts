import {
    parseFluxReadBalanceYearSeries,
    type FluxReadBalanceApiBody
} from './validateFluxReadBalanceResponse';
import {
    FINANCE_DATA_CHANGED_EVENT,
    fluxBalanceCacheGeneration,
    invalidateFluxBalanceSeriesCache,
    readFluxBalanceSeriesCache,
    writeFluxBalanceSeriesCache
} from './fluxBalanceSeriesCacheCore';
import { apiFetch } from '../../../lib/http';

export {
    FINANCE_DATA_CHANGED_EVENT,
    fluxBalanceCacheGeneration,
    invalidateFluxBalanceSeriesCache,
    peekFluxBalanceSeriesCache,
    subscribeFluxBalanceSeriesCache
} from './fluxBalanceSeriesCacheCore';

export type LoadFluxChartBalanceOptions = {
    bypassCache?: boolean;
    /** Geração capturada no início do request (anti repovoamento pós-invalidação). */
    requestGeneration?: number;
};

async function fetchFluxReadBalanceEndFromApi(civilYear: number): Promise<(number | null)[]> {
    const q = new URLSearchParams({
        scope: 'year',
        civilYear: String(civilYear),
        includeBalanceSeries: '1'
    });
    const body = await apiFetch<FluxReadBalanceApiBody>(`/api/finance/flux/read-only?${q}`);
    return parseFluxReadBalanceYearSeries(body, civilYear);
}

/** Série anual de saldo — API 5.6 (sem `/api/dashboard/balance`). */
export async function loadFluxChartBalanceSeries(
    userId: string,
    civilYear: number,
    opts?: LoadFluxChartBalanceOptions
): Promise<(number | null)[]> {
    const uid = String(userId ?? '').trim();
    if (!uid) {
        throw new Error('Usuário não identificado para cache de saldo do gráfico');
    }
    const atGeneration = opts?.requestGeneration ?? fluxBalanceCacheGeneration();

    if (!opts?.bypassCache) {
        const hit = readFluxBalanceSeriesCache(uid, civilYear);
        if (hit) return hit.series;
    }

    const series = await fetchFluxReadBalanceEndFromApi(civilYear);

    if (atGeneration !== fluxBalanceCacheGeneration()) {
        throw new Error('Cache de saldo invalidado — atualize o gráfico');
    }

    writeFluxBalanceSeriesCache(uid, civilYear, series, atGeneration);
    return series;
}

if (typeof window !== 'undefined') {
    window.addEventListener(FINANCE_DATA_CHANGED_EVENT, () => invalidateFluxBalanceSeriesCache());
}