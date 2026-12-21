export const FINANCE_DATA_CHANGED_EVENT = 'finance:data-changed';

type CacheEntry = {
    series: (number | null)[];
    fetchedAt: number;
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
    return cache.get(fluxBalanceCacheKey(userId, civilYear))?.series ?? null;
}

export function writeFluxBalanceSeriesCache(userId: string, civilYear: number, series: (number | null)[]) {
    cache.set(fluxBalanceCacheKey(userId, civilYear), { series, fetchedAt: Date.now() });
}

export function readFluxBalanceSeriesCache(userId: string, civilYear: number) {
    return cache.get(fluxBalanceCacheKey(userId, civilYear)) ?? null;
}