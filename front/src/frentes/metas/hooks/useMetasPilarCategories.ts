import { useMemo } from 'react';
import { useLifeTaskCategories } from '../../tarefas/hooks/useLifeTaskCategories';
import { metasPilarCategories } from '../domain/metaCategoryDisplay';

export function useMetasPilarCategories() {
    const all = useLifeTaskCategories();
    return useMemo(() => metasPilarCategories(all), [all]);
}