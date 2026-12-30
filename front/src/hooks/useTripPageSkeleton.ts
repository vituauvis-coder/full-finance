import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { isTransporteTabRouteChange } from '@motor/viagens/viagens-route-skeleton.js';
import { VIAGENS_SKELETON_MIN_MS } from '../lib/skeletonTiming';
import { useViagensRouteShellGate } from './useViagensRouteShellGate';

/** Skeleton da ficha/módulos de viagem durante fetch da trip ou troca de rota. */
export function useTripPageSkeleton(tripLoading: boolean) {
    const { pathname, search } = useLocation();
    const routeKey = `${pathname}${search}`;
    const prevPath = useRef(pathname);
    const tabSwap = isTransporteTabRouteChange(prevPath.current, pathname);
    const [modulePulse, setModulePulse] = useState(true);

    useEffect(() => {
        const from = prevPath.current;
        prevPath.current = pathname;
        if (isTransporteTabRouteChange(from, pathname)) {
            setModulePulse(false);
            return;
        }
        setModulePulse(true);
    }, [pathname]);

    useEffect(() => {
        if (tripLoading) return;
        const t = window.setTimeout(() => setModulePulse(false), VIAGENS_SKELETON_MIN_MS);
        return () => window.clearTimeout(t);
    }, [tripLoading, routeKey]);

    return useViagensRouteShellGate(tripLoading || (modulePulse && !tabSwap));
}
