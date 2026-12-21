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
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [presentation, setPresentation] = useState<FinanceCanonicalPresentation | null>(null);
    const [cacheTick, setCacheTick] = useState(0);
    const requestIdRef = useRef(0);
    const bypassNextRef = useRef(false);

    useEffect(() => subscribePresentationReadCache(() => setCacheTick((t) => t + 1)), []);

    useEffect(() => {
        setPresentation(null);
        setError(null);
    }, [enabled, user?.uid, webPeriod, civilYear]);

    const run = useCallback(async () => {
        const uid = user?.uid;
        if (!enabled || !uid) {
            setPresentation(null);
            setError(null);
            setLoading(false);
            return;
        }
        const reqId = ++requestIdRef.current;
        const genAtStart = presentationReadCacheGeneration();
        const bypassCache = bypassNextRef.current;
        bypassNextRef.current = false;

        setLoading(true);
        setError(null);
        try {
            const throughDay = resolvePresentationThroughDay(webPeriod, civilYear);
            const pres = await loadFinancePresentationRead(uid, {
                webPeriod,
                civilYear,
                throughDay,
                bypassCache,
                requestGeneration: genAtStart
            });
            if (reqId !== requestIdRef.current) return;
            if (genAtStart !== presentationReadCacheGeneration()) return;
            setPresentation(pres);
            setError(null);
        } catch (e) {
            if (reqId !== requestIdRef.current) return;
            if (e instanceof PresentationReadStaleError) return;
            setPresentation(null);
            setError(e instanceof Error ? e.message : 'Erro ao carregar indicadores canônicos');
        } finally {
            if (reqId === requestIdRef.current) setLoading(false);
        }
    }, [enabled, user?.uid, webPeriod, civilYear, cacheTick]);

    useEffect(() => {
        void run();
    }, [run]);

    const retry = useCallback(() => {
        bypassNextRef.current = true;
        void run();
    }, [run]);

    return { loading, error, presentation, retry };
}