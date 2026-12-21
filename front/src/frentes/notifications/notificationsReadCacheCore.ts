import { FINANCE_DATA_CHANGED_EVENT } from '../dashboard/domain/fluxBalanceSeriesCacheCore';

export { FINANCE_DATA_CHANGED_EVENT };

export type NotificationsReadCacheEntry = {
    generation: number;
    fetchedAt: number;
    horizonDays: number;
    body: unknown;
};

let generation = 0;
const byUser = new Map<string, NotificationsReadCacheEntry>();

export function notificationsReadCacheGeneration(): number {
    return generation;
}

export function invalidateNotificationsReadCache(userId?: string) {
    generation += 1;
    if (userId) {
        const uid = String(userId).trim();
        if (uid) byUser.delete(uid);
        return;
    }
    byUser.clear();
}

export function readNotificationsReadCache(
    userId: string,
    horizonDays: number
): NotificationsReadCacheEntry | null {
    const hit = byUser.get(String(userId).trim());
    if (!hit || hit.horizonDays !== horizonDays) return null;
    if (hit.generation !== generation) return null;
    return hit;
}

export function writeNotificationsReadCache(
    userId: string,
    horizonDays: number,
    body: unknown,
    atGeneration: number
) {
    if (atGeneration !== generation) return;
    byUser.set(String(userId).trim(), {
        generation,
        fetchedAt: Date.now(),
        horizonDays,
        body
    });
}