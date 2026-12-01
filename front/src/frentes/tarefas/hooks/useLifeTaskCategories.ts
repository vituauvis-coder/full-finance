import { useMemo } from 'react';
import { useFinanceData } from '../../../app/FinanceDataProvider';
import { mergeFixedTaskCategories, sortTarefasCategories } from '../domain/fixedCategories';
import type { LifeTaskCategory } from '../types';

export function useLifeTaskCategories(): LifeTaskCategory[] {
    const { data } = useFinanceData();
    return useMemo(
        () =>
            sortTarefasCategories(
                mergeFixedTaskCategories((data?.userLifeTaskCategories ?? []) as LifeTaskCategory[])
            ),
        [data?.userLifeTaskCategories]
    );
}