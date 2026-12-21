export const FINANCE_DATA_CHANGED_EVENT = 'finance:data-changed';

type CacheEntry = {
    series: (number | null)[];
    fetchedAt: number;
    generation: number;
};

const cache = new Map<string, CacheEntry>();
let generation = 0;
const listeners = new Set<() => void>();

export function fluxBalanceCacheKey(userId: string, civilYear: number) {
    return `${userId}:${civilYear}`;
}

export function fluxBalanceCacheGeneration() {
    return generation;
}

export function subscribeFluxBalanceSeriesCache(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function invalidateFluxBalanceSeriesCache(userId?: string) {
    if (!userId) {
        cache.clear();
    } else {
        for (const key of cache.keys()) {
            if (key.startsWith(`${userId}:`)) cache.delete(key);
        }
    }
    generation += 1;
    for (const fn of listeners) fn();
}

export function peekFluxBalanceSeriesCache(userId: string, civilYear: number) {
    const entry = cache.get(fluxBalanceCacheKey(userId, civilYear));
    if (!entry || entry.generation !== generation) {
        if (entry) cache.delete(fluxBalanceCacheKey(userId, civilYear));
        return null;
    }
    return entry.series;
}

/** Grava só se `atGeneration` ainda for a geração ativa (evita repovoar após invalidação). */
export function writeFluxBalanceSeriesCache(
    userId: string,
    civilYear: number,
    series: (number | null)[],
    atGeneration: number
): boolean {
    if (atGeneration !== generation) return false;
    cache.set(fluxBalanceCacheKey(userId, civilYear), {
        series,
        fetchedAt: Date.now(),
        generation: atGeneration
    });
    return true;
}

export function readFluxBalanceSeriesCache(userId: string, civilYear: number) {
    const key = fluxBalanceCacheKey(userId, civilYear);
    const entry = cache.get(key);
    if (!entry || entry.generation !== generation) {
        if (entry) cache.delete(key);
        return null;
    }
    return entry;
}