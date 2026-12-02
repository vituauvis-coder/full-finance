import { apiFetch } from '../../../lib/http';
import type { LifeGoal, MetaGoalKind, MetaLifeCategory, MetaQuadrant, MetaStatus, MetaTask } from '../types';

export type GoalPayload = {
    name: string;
    targetAmount?: number;
    currentAmount?: number;
    goalType?: string;
    lifeCategory: MetaLifeCategory | string;
    quadrant: MetaQuadrant | string;
    status: MetaStatus | string;
    progressPercent: number;
    goalYear: number;
    linkedAccountIds: string[];
    description?: string;
    obstacles?: string[];
    tasks?: MetaTask[];
    targetDeadline?: string | null;
    quarter?: string;
    goalKind?: MetaGoalKind | string;
    goalIcon?: string;
};

export async function createGoal(body: GoalPayload): Promise<LifeGoal> {
    return apiFetch<LifeGoal>('/api/goals', { method: 'POST', body: JSON.stringify(body) });
}

export async function updateGoal(id: string, body: Partial<GoalPayload>): Promise<LifeGoal> {
    return apiFetch<LifeGoal>(`/api/goals/${id}`, { method: 'PUT', body: JSON.stringify(body) });
}

export async function deleteGoal(id: string): Promise<void> {
    await apiFetch(`/api/goals/${id}`, { method: 'DELETE' });
}