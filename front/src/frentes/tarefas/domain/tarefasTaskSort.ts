import { normalizeTaskStatus } from './taskStatuses';
import type { LifeTask } from '../types';

function isDoneTask(task: LifeTask): boolean {
    return normalizeTaskStatus(task.status) === 'feita';
}

/** Pendentes primeiro; concluídas (feita) ao final. */
export function sortTarefasForDisplay(tasks: LifeTask[]): LifeTask[] {
    return [...tasks].sort((a, b) => {
        const ad = isDoneTask(a) ? 1 : 0;
        const bd = isDoneTask(b) ? 1 : 0;
        if (ad !== bd) return ad - bd;
        const dueA = a.dueDate ?? '';
        const dueB = b.dueDate ?? '';
        if (dueA && dueB && dueA !== dueB) return dueA.localeCompare(dueB);
        if (dueA && !dueB) return -1;
        if (!dueA && dueB) return 1;
        return a.title.localeCompare(b.title, 'pt-BR');
    });
}

export function findLifeTaskById(
    id: string,
    lifeTasks: LifeTask[],
    tripChecklistTasks: LifeTask[],
    rawFallback?: LifeTask[]
): LifeTask | null {
    return (
        tripChecklistTasks.find((t) => t.id === id) ??
        lifeTasks.find((t) => t.id === id) ??
        rawFallback?.find((t) => t.id === id) ??
        null
    );
}