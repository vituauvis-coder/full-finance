import { PROJECT_BOARD_ORDER, normalizeProjectBoardStatus } from './projectBoard';
import { projectCompletionPct } from './projectMeta';
import type { LifeProject, ProjectBoardStatus } from '../types';

const MS_DAY = 86_400_000;

export type ProjetosHubStats = {
    projectCount: number;
    taskCount: number;
    avgCompletionPct: number;
    byPhase: Record<ProjectBoardStatus, number>;
    dueSoon: LifeProject[];
    overdue: LifeProject[];
    noDue: number;
};

export function summarizeProjetosHub(projects: LifeProject[], today = new Date()): ProjetosHubStats {
    const byPhase = Object.fromEntries(PROJECT_BOARD_ORDER.map((k) => [k, 0])) as Record<ProjectBoardStatus, number>;
    let taskCount = 0;
    let completionSum = 0;
    const dueSoon: LifeProject[] = [];
    const overdue: LifeProject[] = [];
    let noDue = 0;

    const todayMs = new Date(`${today.toISOString().slice(0, 10)}T12:00:00`).getTime();
    const soonLimit = todayMs + 14 * MS_DAY;

    for (const p of projects) {
        const phase = normalizeProjectBoardStatus(p.boardStatus);
        byPhase[phase] = (byPhase[phase] ?? 0) + 1;
        taskCount += p.taskCount ?? 0;
        completionSum += projectCompletionPct(p);

        if (!p.dueDate) {
            noDue += 1;
            continue;
        }
        const dueMs = new Date(`${p.dueDate}T12:00:00`).getTime();
        if (dueMs < todayMs) overdue.push(p);
        else if (dueMs <= soonLimit) dueSoon.push(p);
    }

    dueSoon.sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
    overdue.sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));

    return {
        projectCount: projects.length,
        taskCount,
        avgCompletionPct: projects.length ? Math.round(completionSum / projects.length) : 0,
        byPhase,
        dueSoon,
        overdue,
        noDue
    };
}

export function formatProjetoDueShort(iso: string | null | undefined): string | null {
    if (!iso) return null;
    const fmt = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
    return fmt.format(new Date(`${iso.slice(0, 10)}T12:00:00`));
}

export function projetoDueUrgency(
    dueDate: string | null | undefined,
    today = new Date()
): 'overdue' | 'soon' | 'ok' | null {
    if (!dueDate) return null;
    const todayMs = new Date(`${today.toISOString().slice(0, 10)}T12:00:00`).getTime();
    const dueMs = new Date(`${dueDate.slice(0, 10)}T12:00:00`).getTime();
    if (dueMs < todayMs) return 'overdue';
    if (dueMs <= todayMs + 14 * MS_DAY) return 'soon';
    return 'ok';
}