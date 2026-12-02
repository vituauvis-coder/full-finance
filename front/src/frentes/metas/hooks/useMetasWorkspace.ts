import { useCallback, useMemo, useState } from 'react';
import type { MetaViewMode } from '../types';

const YEAR_KEY = 'meu-mundo:metas-year';

export type MetaCategoryFilter = 'todas' | 'pessoal' | 'hobbies' | 'saude' | 'trabalho' | 'academico';

export function useMetasWorkspace() {
    const currentYear = new Date().getFullYear();
    const [year, setYearState] = useState(() => {
        try {
            const raw = localStorage.getItem(YEAR_KEY);
            const y = parseInt(raw ?? '', 10);
            return Number.isFinite(y) ? y : currentYear;
        } catch {
            return currentYear;
        }
    });
    const [categoryFilter, setCategoryFilter] = useState<MetaCategoryFilter>('todas');
    const [viewMode, setViewMode] = useState<MetaViewMode>('matriz');

    const setYear = useCallback((y: number) => {
        setYearState(y);
        try {
            localStorage.setItem(YEAR_KEY, String(y));
        } catch {
            /* ignore */
        }
    }, []);

    const yearOptions = useMemo(() => {
        const years = new Set([currentYear, currentYear - 1, currentYear + 1, year]);
        return [...years].sort((a, b) => b - a);
    }, [currentYear, year]);

    return {
        year,
        setYear,
        yearOptions,
        categoryFilter,
        setCategoryFilter,
        viewMode,
        setViewMode
    };
}