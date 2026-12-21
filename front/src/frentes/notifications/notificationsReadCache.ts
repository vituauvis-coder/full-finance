import { apiFetch } from '../../lib/http';
import type { NotificationsReadApiBody, FinanceNotificationsReadPresentation } from './notificationsReadTypes';
import {
    FINANCE_DATA_CHANGED_EVENT,
    invalidateNotificationsReadCache,
    notificationsReadCacheGeneration,
    readNotificationsReadCache,
    writeNotificationsReadCache
} from './notificationsReadCacheCore';

export {
    FINANCE_DATA_CHANGED_EVENT,
    invalidateNotificationsReadCache,
    notificationsReadCacheGeneration
} from './notificationsReadCacheCore';

export type LoadNotificationsReadOptions = {
    bypassCache?: boolean;
    horizonDays?: number;
    includeUpcoming?: boolean;
    upcomingLimit?: number;
    requestGeneration?: number;
};

function parsePresentation(body: NotificationsReadApiBody): FinanceNotificationsReadPresentation {
    if (!body?.presentation?.sections) {
        throw new Error('Resposta notifications/read-only inválida');
    }
    return body.presentation;
}

async function fetchFromApi(opts: LoadNotificationsReadOptions): Promise<FinanceNotificationsReadPresentation> {
    const horizonDays = opts.horizonDays ?? 14;
    const q = new URLSearchParams({
        horizonDays: String(horizonDays),
        includeUpcoming: opts.includeUpcoming === false ? '0' : '1'
    });
    if (opts.upcomingLimit != null) {
        q.set('upcomingLimit', String(opts.upcomingLimit));
    }
    const body = await apiFetch<NotificationsReadApiBody>(
        `/api/finance/notifications/read-only?${q}`
    );
    return parsePresentation(body);
}

/** Bandeja canônica 5.7 — substitui `useHeaderComputedNotifications` no header. */
export async function loadNotificationsReadPresentation(
    userId: string,
    opts?: LoadNotificationsReadOptions
): Promise<FinanceNotificationsReadPresentation> {
    const uid = String(userId ?? '').trim();
    if (!uid) throw new Error('Usuário não identificado para notificações');
    const horizonDays = opts?.horizonDays ?? 14;
    const atGeneration = opts?.requestGeneration ?? notificationsReadCacheGeneration();

    if (!opts?.bypassCache) {
        const hit = readNotificationsReadCache(uid, horizonDays);
        if (hit?.body) {
            return parsePresentation(hit.body as NotificationsReadApiBody);
        }
    }

    const presentation = await fetchFromApi({ ...opts, horizonDays });
    writeNotificationsReadCache(
        uid,
        horizonDays,
        { presentation } satisfies NotificationsReadApiBody,
        atGeneration
    );
    return presentation;
}

if (typeof window !== 'undefined') {
    window.addEventListener(FINANCE_DATA_CHANGED_EVENT, () => invalidateNotificationsReadCache());
}