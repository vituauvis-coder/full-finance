import { useCallback, useEffect, useState } from 'react';
import { useFinanceData } from '../app/FinanceDataProvider';
import {
    invalidateNotificationsReadCache,
    loadNotificationsReadPresentation,
    notificationsReadCacheGeneration
} from '../frentes/notifications/notificationsReadCache';
import {
    bandejaRowsFromPresentation,
    type BandejaRow
} from '../frentes/notifications/notificationsReadTypes';

const BANDEJA_HORIZON_DAYS = 14;

export function useCanonicalNotificationsBandeja() {
    const { data, refresh } = useFinanceData();
    const userId = String(data?.userProfile?.id ?? '').trim();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [bellCount, setBellCount] = useState(0);
    const [rows, setRows] = useState<BandejaRow[]>([]);

    const load = useCallback(
        async (opts?: { bypassCache?: boolean }) => {
            if (!userId) {
                setLoading(false);
                setRows([]);
                setBellCount(0);
                return;
            }
            setError(null);
            setLoading(true);
            const gen = notificationsReadCacheGeneration();
            try {
                const presentation = await loadNotificationsReadPresentation(userId, {
                    horizonDays: BANDEJA_HORIZON_DAYS,
                    includeUpcoming: false,
                    bypassCache: opts?.bypassCache,
                    requestGeneration: gen
                });
                if (gen !== notificationsReadCacheGeneration()) return;
                setBellCount(presentation.bellCount ?? presentation.bandejaEligibleCount ?? 0);
                setRows(bandejaRowsFromPresentation(presentation));
            } catch (e) {
                setError(e instanceof Error ? e.message : 'Erro ao carregar avisos');
                setRows([]);
                setBellCount(0);
            } finally {
                setLoading(false);
            }
        },
        [userId]
    );

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        const onChanged = () => {
            invalidateNotificationsReadCache(userId || undefined);
            void load({ bypassCache: true });
        };
        window.addEventListener('finance:data-changed', onChanged);
        return () => window.removeEventListener('finance:data-changed', onChanged);
    }, [load, userId]);

    const markAllRead = useCallback(async () => {
        const { apiFetch } = await import('../lib/http');
        await apiFetch('/api/notifications/read-all', { method: 'PATCH' });
        invalidateNotificationsReadCache(userId);
        await refresh();
        await load({ bypassCache: true });
    }, [load, refresh, userId]);

    return {
        loading,
        error,
        bellCount,
        rows,
        retry: () => load({ bypassCache: true }),
        markAllRead,
        unreadPersistedOnly: false
    };
}