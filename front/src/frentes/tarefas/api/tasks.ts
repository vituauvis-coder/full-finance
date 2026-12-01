import { apiFetch } from '../../../lib/http';
import type { LifeTask, TarefaSubtask } from '../types';

export type LifeTaskPayload = {
    title: string;
    categoryId?: string | null;
    lifeCategory?: string;
    status?: string;
    priority?: string;
    description?: string;
    subtasks?: TarefaSubtask[];
    startDate?: string | null;
    dueDate?: string | null;
    dueTimeStart?: string | null;
    dueTimeEnd?: string | null;
    recurrenceRule?: string | null;
    pinned?: boolean;
    projectId?: string | null;
    projectBoardStatus?: string | null;
};

export function createLifeTask(body: LifeTaskPayload) {
    return apiFetch<LifeTask>('/api/life-tasks', { method: 'POST', body: JSON.stringify(body) });
}

export function updateLifeTask(id: string, body: Partial<LifeTaskPayload>) {
    return apiFetch<LifeTask>(`/api/life-tasks/${id}`, { method: 'PUT', body: JSON.stringify(body) });
}

export async function deleteLifeTask(id: string) {
    await apiFetch(`/api/life-tasks/${id}`, { method: 'DELETE' });
}