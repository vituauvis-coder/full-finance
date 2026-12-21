import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../app/AuthProvider';
import type { FinanceCanonicalPresentation } from './presentationReadTypes';
import { loadFinancePresentationRead, presentationReadCacheGeneration } from './presentationReadCache';
import { resolvePresentationThroughDay } from './presentationReadEligibility';

export type PresentationReadState = {
    loading: boolean;
    error: string | null;
    presentation: FinanceCanonicalPresentation | null;
    retry: () => void;
};

export function useFinancePresentationRead(
    enabled: boolean,
    period: string,
    civilYear: number
): PresentationReadState {
    const { user } = useAuth();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [presentation, setPresentation] = useState<FinanceCanonicalPresentation | null>(null);
    const requestIdRef = useRef(0);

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
        setLoading(true);
        setError(null);
        try {
            const throughDay = resolvePresentationThroughDay(period, civilYear);
            const pres = await loadFinancePresentationRead(uid, {
                period,
                civilYear,
                throughDay,
                requestGeneration: genAtStart
            });
            if (reqId !== requestIdRef.current) return;
            setPresentation(pres);
            setError(null);
        } catch (e) {
            if (reqId !== requestIdRef.current) return;
            setPresentation(null);
            setError(e instanceof Error ? e.message : 'Erro ao carregar indicadores canônicos');
        } finally {
            if (reqId === requestIdRef.current) setLoading(false);
        }
    }, [enabled, user?.uid, period, civilYear]);

    useEffect(() => {
        void run();
    }, [run]);

    return { loading, error, presentation, retry: () => void run() };
}