import { apiFetch } from '../../../lib/http';
import type { LifeProject } from '../types';

export type LifeProjectPayload = {
    title: string;
    description?: string;
    priority?: string;
    accentColor?: string;
    startDate?: string | null;
    dueDate?: string | null;
    tags?: string[];
    boardStatus?: string;
    archived?: boolean;
};

export function createLifeProject(body: LifeProjectPayload) {
    return apiFetch<LifeProject>('/api/life-projects', { method: 'POST', body: JSON.stringify(body) });
}

export function updateLifeProject(id: string, body: Partial<LifeProjectPayload>) {
    return apiFetch<LifeProject>(`/api/life-projects/${id}`, { method: 'PUT', body: JSON.stringify(body) });
}

/** Remove do kanban; DELETE no servidor ou arquivamento se a rota ainda não existir. */
export async function deleteLifeProject(id: string): Promise<{ ok: boolean }> {
    try {
        return await apiFetch<{ ok: boolean }>(`/api/life-projects/${id}`, { method: 'DELETE' });
    } catch (e) {
        const msg = e instanceof Error ? e.message : '';
        if (!msg.includes('Servidor desatualizado')) throw e;
        await updateLifeProject(id, { archived: true });
        return { ok: true };
    }
}

export function inviteLifeProjectMember(
    projectId: string,
    payload: { userId?: string; email?: string; role?: 'editor' | 'viewer' }
) {
    const { userId, email, role = 'editor' } = payload;
    return apiFetch<LifeProject>(`/api/life-projects/${projectId}/members`, {
        method: 'POST',
        body: JSON.stringify({ userId, email, role })
    });
}

export function removeLifeProjectMember(projectId: string, memberUserId: string) {
    return apiFetch<LifeProject>(`/api/life-projects/${projectId}/members/${memberUserId}`, { method: 'DELETE' });
}

export function createLifeProjectTag(label: string) {
    return apiFetch<{ tags: string[] }>('/api/life-project-tags', {
        method: 'POST',
        body: JSON.stringify({ label })
    });
}