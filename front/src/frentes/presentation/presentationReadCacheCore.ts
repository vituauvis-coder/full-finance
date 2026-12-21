import type { PresentationReadApiBody } from './presentationReadTypes';

export type PresentationReadCacheEntry = {
    generation: number;
    fetchedAt: number;
    cacheKey: string;
    userId: string;
    body: PresentationReadApiBody;
};

let generation = 0;
const byUser = new Map<string, PresentationReadCacheEntry>();
const listeners = new Set<() => void>();

export function presentationReadCacheGeneration(): number {
    return generation;
}

export function subscribePresentationReadCache(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function presentationReadCacheKey(query: {
    webPeriod: string;
    civilYear: number;
    throughDay?: number;
}): string {
    const td =
        query.throughDay == null || !Number.isFinite(query.throughDay)
            ? 'full'
            : String(Math.floor(query.throughDay));
    return `${String(query.webPeriod).trim()}|${query.civilYear}|${td}`;
}

export function invalidatePresentationReadCache(userId?: string) {
    generation += 1;
    if (userId) {
        const uid = String(userId).trim();
        if (!uid) return;
        for (const key of [...byUser.keys()]) {
            if (key.startsWith(`${uid}::`)) byUser.delete(key);
        }
    } else {
        byUser.clear();
    }
    for (const fn of listeners) fn();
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
    if (hit.userId !== String(userId).trim()) return null;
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
        userId: String(userId).trim(),
        body
    });
}