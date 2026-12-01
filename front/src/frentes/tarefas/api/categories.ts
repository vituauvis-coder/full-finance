import { apiFetch } from '../../../lib/http';
import type { LifeTaskCategory } from '../types';

export type LifeTaskCategoryPayload = {
    label: string;
    color: string;
    sortOrder?: number;
};

export function createLifeTaskCategory(body: LifeTaskCategoryPayload) {
    return apiFetch<LifeTaskCategory>('/api/life-task-categories', { method: 'POST', body: JSON.stringify(body) });
}

export function updateLifeTaskCategory(id: string, body: Partial<LifeTaskCategoryPayload>) {
    return apiFetch<LifeTaskCategory>(`/api/life-task-categories/${id}`, {
        method: 'PUT',
        body: JSON.stringify(body)
    });
}

export async function deleteLifeTaskCategory(id: string) {
    await apiFetch(`/api/life-task-categories/${id}`, { method: 'DELETE' });
}

export function reorderLifeTaskCategories(order: string[]) {
    return apiFetch<{ categories: LifeTaskCategory[] }>('/api/life-task-categories/reorder', {
        method: 'PUT',
        body: JSON.stringify({ order })
    });
}