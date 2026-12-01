import { useState } from 'react';
import type { TarefaViewMode } from '../types';

export type TarefaCategoryFilter = 'todas' | string;

export function useTarefasWorkspace() {
    const [categoryFilter, setCategoryFilter] = useState<TarefaCategoryFilter>('todas');
    const [viewMode, setViewMode] = useState<TarefaViewMode>('board');

    return {
        categoryFilter,
        setCategoryFilter,
        viewMode,
        setViewMode
    };
}