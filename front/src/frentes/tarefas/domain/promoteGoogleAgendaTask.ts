import { createLifeTask } from '../api/tasks';
import { normalizeTaskStatus } from './taskStatuses';
import type { LifeTask } from '../types';

/** Converte evento Google classificado como tarefa em tarefa do Meu Mundo. */
export async function promoteGoogleAgendaTask(task: LifeTask, nextDone: boolean) {
    await createLifeTask({
        title: task.title,
        description: task.description ?? '',
        dueDate: task.dueDate ?? null,
        dueTimeStart: task.dueTimeStart ?? null,
        dueTimeEnd: task.dueTimeEnd ?? null,
        categoryId: task.categoryId ?? null,
        status: nextDone ? 'feita' : normalizeTaskStatus(task.status),
        priority: task.priority ?? 'nenhuma',
        lifeCategory: task.lifeCategory ?? 'google_calendar'
    });
}