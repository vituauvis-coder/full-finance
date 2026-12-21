import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../app/AuthProvider';
import type { FinanceCanonicalPresentation } from './presentationReadTypes';
import {
    loadFinancePresentationRead,
    PresentationReadStaleError,
    presentationReadCacheGeneration
} from './presentationReadCache';
import { subscribePresentationReadCache } from './presentationReadCacheCore';
import { resolvePresentationThroughDay } from './presentationCivilPeriod';
import {
    pickPresentationReadForContext,
    presentationReadContextKey,
    type PresentationReadBound
} from './presentationReadContext';

export type PresentationReadState = {
    loading: boolean;
    error: string | null;
    presentation: FinanceCanonicalPresentation | null;
    retry: () => void;
};

export function useFinancePresentationRead(
    enabled: boolean,
    webPeriod: string,
    civilYear: number
): PresentationReadState {
    const { user } = useAuth();
    const activeKey = presentationReadContextKey(enabled, user?.uid, webPeriod, civilYear);
    const [bound, setBound] = useState<PresentationReadBound<FinanceCanonicalPresentation>>({
        contextKey: '',
        loading: false,
        error: null,
        presentation: null
    });
    const [cacheTick, setCacheTick] = useState(0);
    const requestIdRef = useRef(0);
    const bypassNextRef = useRef(false);

    useEffect(() => subscribePresentationReadCache(() => setCacheTick((t) => t + 1)), []);

    const run = useCallback(async () => {
        const uid = user?.uid;
        const ctxKey = presentationReadContextKey(enabled, uid, webPeriod, civilYear);
        if (!ctxKey) {
            setBound({ contextKey: '', loading: false, error: null, presentation: null });
            return;
        }
        const reqId = ++requestIdRef.current;
        const genAtStart = presentationReadCacheGeneration();
        const bypassCache = bypassNextRef.current;
        bypassNextRef.current = false;

        setBound({
            contextKey: ctxKey,
            loading: true,
            error: null,
            presentation: null
        });

        try {
            const throughDay = resolvePresentationThroughDay(webPeriod, civilYear);
            const pres = await loadFinancePresentationRead(uid!, {
                webPeriod,
                civilYear,
                throughDay,
                bypassCache,
                requestGeneration: genAtStart
            });
            if (reqId !== requestIdRef.current) return;
            if (
                presentationReadContextKey(enabled, uid, webPeriod, civilYear) !== ctxKey
            ) {
                return;
            }
            if (genAtStart !== presentationReadCacheGeneration()) return;
            setBound({
                contextKey: ctxKey,
                loading: false,
                error: null,
                presentation: pres
            });
        } catch (e) {
            if (reqId !== requestIdRef.current) return;
            if (
                presentationReadContextKey(enabled, uid, webPeriod, civilYear) !== ctxKey
            ) {
                return;
            }
            if (e instanceof PresentationReadStaleError) {
                setBound({
                    contextKey: ctxKey,
                    loading: false,
                    error: null,
                    presentation: null
                });
                return;
            }
            setBound({
                contextKey: ctxKey,
                loading: false,
                error: e instanceof Error ? e.message : 'Erro ao carregar indicadores canônicos',
                presentation: null
            });
        }
    }, [enabled, user?.uid, webPeriod, civilYear, cacheTick]);

    useEffect(() => {
        void run();
    }, [run]);

    const retry = useCallback(() => {
        bypassNextRef.current = true;
        void run();
    }, [run]);

    const visible = pickPresentationReadForContext(bound, activeKey);

    return {
        loading: visible.loading,
        error: visible.error,
        presentation: visible.presentation,
        retry
    };
}