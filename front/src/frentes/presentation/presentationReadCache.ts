import { apiFetch } from '../../lib/http';
import { FINANCE_DATA_CHANGED_EVENT } from '../dashboard/domain/fluxBalanceSeriesCacheCore';
import type { FinanceCanonicalPresentation, PresentationReadApiBody, PresentationReadQuery } from './presentationReadTypes';
import {
    invalidatePresentationReadCache,
    presentationReadCacheGeneration,
    presentationReadCacheKey,
    readPresentationReadCache,
    writePresentationReadCache
} from './presentationReadCacheCore';

export {
    invalidatePresentationReadCache,
    presentationReadCacheGeneration,
    presentationReadCacheKey
} from './presentationReadCacheCore';

export type LoadPresentationReadOptions = PresentationReadQuery & {
    bypassCache?: boolean;
    requestGeneration?: number;
};

function parseBody(body: PresentationReadApiBody): FinanceCanonicalPresentation {
    if (!body?.presentation?.meta?.version) {
        throw new Error('Resposta presentation/read-only inválida');
    }
    return body.presentation;
}

async function fetchFromApi(query: PresentationReadQuery): Promise<PresentationReadApiBody> {
    const q = new URLSearchParams({
        period: query.period,
        civilYear: String(query.civilYear)
    });
    if (query.throughDay != null && Number.isFinite(query.throughDay)) {
        q.set('throughDay', String(Math.floor(query.throughDay)));
    }
    return apiFetch<PresentationReadApiBody>(`/api/finance/presentation/read-only?${q}`);
}

/** Cache compartilhado por usuário + competência (Fase 6). */
export async function loadFinancePresentationRead(
    userId: string,
    opts: LoadPresentationReadOptions
): Promise<FinanceCanonicalPresentation> {
    const uid = String(userId ?? '').trim();
    if (!uid) throw new Error('Usuário não identificado para presentation');
    const cacheKey = presentationReadCacheKey(opts);
    const atGeneration = opts.requestGeneration ?? presentationReadCacheGeneration();

    if (!opts.bypassCache) {
        const hit = readPresentationReadCache(uid, cacheKey);
        if (hit?.body) return parseBody(hit.body);
    }

    const body = await fetchFromApi(opts);
    writePresentationReadCache(uid, cacheKey, body, atGeneration);
    return parseBody(body);
}

if (typeof window !== 'undefined') {
    window.addEventListener(FINANCE_DATA_CHANGED_EVENT, () => invalidatePresentationReadCache());
}