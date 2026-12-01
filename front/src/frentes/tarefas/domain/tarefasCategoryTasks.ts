import { lifeTaskCategoryKind } from './fixedCategories';
import { isTripChecklistTaskId } from './tripChecklistTasks';
import type { LifeTask, LifeTaskCategory } from '../types';

export function tasksForLifeCategory(
    cat: LifeTaskCategory,
    lifeTasks: LifeTask[],
    tripChecklistTasks: LifeTask[]
): LifeTask[] {
    const kind = lifeTaskCategoryKind(cat);
    if (kind === 'projetos') {
        return lifeTasks.filter((t) => !!t.projectId);
    }
    if (kind === 'viagens') {
        const legacyViagens = lifeTasks.filter(
            (t) =>
                !t.projectId &&
                !isTripChecklistTaskId(t.id) &&
                (t.categoryId === cat.id || t.lifeCategory === 'mod_viagens')
        );
        return [...tripChecklistTasks, ...legacyViagens];
    }
    return lifeTasks.filter((t) => !t.projectId && t.categoryId === cat.id);
}

export function tarefasCategoryCounts(
    lifeTasks: LifeTask[],
    tripChecklistTasks: LifeTask[],
    categories: LifeTaskCategory[]
): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const c of categories) {
        counts[c.id] = tasksForLifeCategory(c, lifeTasks, tripChecklistTasks).length;
    }
    const orphan = lifeTasks.filter((t) => !t.projectId && !t.categoryId).length;
    if (orphan) counts.__orphan = (counts.__orphan ?? 0) + orphan;
    return counts;
}

export function filterTarefasByCategory(
    lifeTasks: LifeTask[],
    tripChecklistTasks: LifeTask[],
    categories: LifeTaskCategory[],
    filter: 'todas' | string
): LifeTask[] {
    if (filter === 'todas') {
        const quick = lifeTasks.filter((t) => !t.projectId);
        const projetos = lifeTasks.filter((t) => !!t.projectId);
        return [...quick, ...projetos, ...tripChecklistTasks];
    }
    const cat = categories.find((c) => c.id === filter);
    if (!cat) return [];
    return tasksForLifeCategory(cat, lifeTasks, tripChecklistTasks);
}

export function mergeAgendaLifeTasks(lifeTasks: LifeTask[], tripChecklistTasks: LifeTask[]): LifeTask[] {
    const withDate = tripChecklistTasks.filter((t) => t.dueDate);
    return [...lifeTasks, ...withDate];
}