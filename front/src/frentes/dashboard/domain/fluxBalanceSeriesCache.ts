import { mapFluxReadBalanceEndToChartSeries, type FluxReadBalanceEndCell } from './mapFluxReadBalanceEnd';
import {
    FINANCE_DATA_CHANGED_EVENT,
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

type FluxReadBalanceResponse = {
    presentation?: {
        series?: {
            balanceEnd?: FluxReadBalanceEndCell[];
        };
    };
};

async function fetchFluxReadBalanceEndFromApi(civilYear: number): Promise<(number | null)[]> {
    const q = new URLSearchParams({
        scope: 'year',
        civilYear: String(civilYear),
        includeBalanceSeries: '1'
    });
    const body = await apiFetch<FluxReadBalanceResponse>(`/api/finance/flux/read-only?${q}`);
    return mapFluxReadBalanceEndToChartSeries(body.presentation?.series?.balanceEnd);
}

/** Série anual de saldo — API 5.6 (sem `/api/dashboard/balance`). */
export async function loadFluxChartBalanceSeries(
    userId: string,
    civilYear: number,
    opts?: { bypassCache?: boolean }
): Promise<(number | null)[]> {
    const uid = String(userId ?? '').trim();
    if (!uid) {
        throw new Error('Usuário não identificado para cache de saldo do gráfico');
    }
    if (!opts?.bypassCache) {
        const hit = readFluxBalanceSeriesCache(uid, civilYear);
        if (hit) return hit.series;
    }
    const series = await fetchFluxReadBalanceEndFromApi(civilYear);
    writeFluxBalanceSeriesCache(uid, civilYear, series);
    return series;
}

if (typeof window !== 'undefined') {
    window.addEventListener(FINANCE_DATA_CHANGED_EVENT, () => invalidateFluxBalanceSeriesCache());
}