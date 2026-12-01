import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchTripsList } from '../../viagens/api/trips';
import type { Trip } from '../../viagens/types';
import { findCategoryByKind } from '../domain/fixedCategories';
import { tripChecklistToLifeTasks } from '../domain/tripChecklistTasks';
import type { LifeTask, LifeTaskCategory } from '../types';

export function useTripChecklistTasks(categories: LifeTaskCategory[]) {
    const [trips, setTrips] = useState<Trip[]>([]);
    const viagensCat = useMemo(() => findCategoryByKind(categories, 'viagens'), [categories]);

    const reload = useCallback(async () => {
        try {
            const res = await fetchTripsList();
            setTrips(res.trips ?? []);
        } catch {
            setTrips([]);
        }
    }, []);

    useEffect(() => {
        void reload();
    }, [reload]);

    const tasks: LifeTask[] = useMemo(() => {
        if (!viagensCat) return [];
        return tripChecklistToLifeTasks(trips, viagensCat.id);
    }, [trips, viagensCat]);

    return { trips, tripChecklistTasks: tasks, reloadTripChecklists: reload };
}