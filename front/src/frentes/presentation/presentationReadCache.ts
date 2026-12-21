import { apiFetch } from '../../lib/http';
import { FINANCE_DATA_CHANGED_EVENT } from '../dashboard/domain/fluxBalanceSeriesCacheCore';
import type { FinanceCanonicalPresentation, PresentationReadApiBody } from './presentationReadTypes';
import {
    invalidatePresentationReadCache,
    presentationReadCacheGeneration,
    presentationReadCacheKey,
    readPresentationReadCache,
    writePresentationReadCache
} from './presentationReadCacheCore';
import { webPeriodToPresentationApiQuery } from './presentationCivilPeriod';
import { assertPresentationReadMatchesQuery } from './validatePresentationReadResponse';

export {
    invalidatePresentationReadCache,
    presentationReadCacheGeneration,
    presentationReadCacheKey,
    subscribePresentationReadCache
} from './presentationReadCacheCore';

export class PresentationReadStaleError extends Error {
    constructor() {
        super('Presentation read stale (cache invalidated)');
        this.name = 'PresentationReadStaleError';
    }
}

export type LoadPresentationReadOptions = {
    /** Período web month-0…11 */
    webPeriod: string;
    civilYear: number;
    throughDay?: number;
    bypassCache?: boolean;
    requestGeneration?: number;
};

function parseBody(body: PresentationReadApiBody): FinanceCanonicalPresentation {
    if (!body?.presentation?.meta?.version) {
        throw new Error('Resposta presentation/read-only inválida');
    }
    return body.presentation;
}

async function fetchFromApi(
    apiPeriod: string,
    civilYear: number,
    throughDay?: number
): Promise<PresentationReadApiBody> {
    const q = new URLSearchParams({
        period: apiPeriod,
        civilYear: String(civilYear)
    });
    if (throughDay != null && Number.isFinite(throughDay)) {
        q.set('throughDay', String(Math.floor(throughDay)));
    }
    return apiFetch<PresentationReadApiBody>(`/api/finance/presentation/read-only?${q}`);
}

/** Cache compartilhado por usuário + competência web (Fase 6). */
export async function loadFinancePresentationRead(
    userId: string,
    opts: LoadPresentationReadOptions
): Promise<FinanceCanonicalPresentation> {
    const uid = String(userId ?? '').trim();
    if (!uid) throw new Error('Usuário não identificado para presentation');

    const apiQuery = webPeriodToPresentationApiQuery(opts.webPeriod, opts.civilYear);
    if (!apiQuery) {
        throw new Error('Período civil inválido para presentation/read-only');
    }

    const cacheKey = presentationReadCacheKey({
        webPeriod: apiQuery.webPeriod,
        civilYear: opts.civilYear,
        throughDay: opts.throughDay
    });
    const atGeneration = opts.requestGeneration ?? presentationReadCacheGeneration();

    if (!opts.bypassCache) {
        const hit = readPresentationReadCache(uid, cacheKey);
        if (hit?.body) {
            const pres = parseBody(hit.body);
            assertPresentationReadMatchesQuery(pres, apiQuery, opts.throughDay);
            return pres;
        }
    }

    const body = await fetchFromApi(apiQuery.apiPeriod, opts.civilYear, opts.throughDay);

    if (atGeneration !== presentationReadCacheGeneration()) {
        throw new PresentationReadStaleError();
    }

    const pres = parseBody(body);
    assertPresentationReadMatchesQuery(pres, apiQuery, opts.throughDay);
    writePresentationReadCache(uid, cacheKey, body, atGeneration);
    return pres;
}

if (typeof window !== 'undefined') {
    window.addEventListener(FINANCE_DATA_CHANGED_EVENT, () => invalidatePresentationReadCache());
}