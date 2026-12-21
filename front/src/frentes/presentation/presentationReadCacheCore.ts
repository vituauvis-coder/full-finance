import type { PresentationReadApiBody } from './presentationReadTypes';

export type PresentationReadCacheEntry = {
    generation: number;
    fetchedAt: number;
    cacheKey: string;
    body: PresentationReadApiBody;
};

let generation = 0;
const byUser = new Map<string, PresentationReadCacheEntry>();

export function presentationReadCacheGeneration(): number {
    return generation;
}

export function presentationReadCacheKey(query: {
    period: string;
    civilYear: number;
    throughDay?: number;
}): string {
    const td =
        query.throughDay == null || !Number.isFinite(query.throughDay)
            ? 'full'
            : String(Math.floor(query.throughDay));
    return `${String(query.period).trim()}|${query.civilYear}|${td}`;
}

export function invalidatePresentationReadCache(userId?: string) {
    generation += 1;
    if (userId) {
        const uid = String(userId).trim();
        if (!uid) return;
        for (const key of [...byUser.keys()]) {
            if (key.startsWith(`${uid}::`)) byUser.delete(key);
        }
        return;
    }
    byUser.clear();
}

function storeKey(userId: string, cacheKey: string) {
    return `${String(userId).trim()}::${cacheKey}`;
}

export function readPresentationReadCache(
    userId: string,
    cacheKey: string
): PresentationReadCacheEntry | null {
    const hit = byUser.get(storeKey(userId, cacheKey));
    if (!hit || hit.cacheKey !== cacheKey) return null;
    if (hit.generation !== generation) return null;
    return hit;
}

export function writePresentationReadCache(
    userId: string,
    cacheKey: string,
    body: PresentationReadApiBody,
    atGeneration: number
) {
    if (atGeneration !== generation) return;
    byUser.set(storeKey(userId, cacheKey), {
        generation,
        fetchedAt: Date.now(),
        cacheKey,
        body
    });
}