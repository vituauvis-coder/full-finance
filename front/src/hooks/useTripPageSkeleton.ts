import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { VIAGENS_SKELETON_MIN_MS } from '../lib/skeletonTiming';
import { useViagensRouteShellGate } from './useViagensRouteShellGate';

/** Skeleton da ficha/módulos de viagem durante fetch da trip ou troca de rota. */
export function useTripPageSkeleton(tripLoading: boolean) {
    const { pathname, search } = useLocation();
    const routeKey = `${pathname}${search}`;
    const [modulePulse, setModulePulse] = useState(true);

    useEffect(() => {
        setModulePulse(true);
    }, [routeKey]);

    useEffect(() => {
        if (tripLoading) return;
        const t = window.setTimeout(() => setModulePulse(false), VIAGENS_SKELETON_MIN_MS);
        return () => window.clearTimeout(t);
    }, [tripLoading, routeKey]);

    return useViagensRouteShellGate(tripLoading || modulePulse);
}