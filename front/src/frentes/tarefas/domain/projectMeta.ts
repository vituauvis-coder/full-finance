import { PROJECT_BOARD_COLUMNS, PROJECT_BOARD_ORDER, normalizeProjectBoardStatus } from './projectBoard';
import type { LifeProject, ProjectBoardStatus } from '../types';

export type ProjectHealth = {
    label: string;
    key: 'planejamento' | 'backlog' | 'em_andamento' | 'revisao' | 'concluido';
};

export function deriveProjectHealth(project: LifeProject): ProjectHealth {
    const cols = project.taskCountsByColumn ?? {};
    const total = project.taskCount ?? 0;
    if (total === 0) return { label: 'Planejamento', key: 'planejamento' };
    const done = Number(cols.done ?? 0);
    const review = Number(cols.review ?? 0);
    const progress = Number(cols.in_progress ?? 0);
    if (done >= total) return { label: 'Concluído', key: 'concluido' };
    if (review > 0) return { label: 'Em revisão', key: 'revisao' };
    if (progress > 0) return { label: 'Em andamento', key: 'em_andamento' };
    return { label: 'Backlog', key: 'backlog' };
}

export function projectCompletionPct(project: LifeProject): number {
    const total = project.taskCount ?? 0;
    if (!total) return 0;
    const done = Number(project.taskCountsByColumn?.done ?? 0);
    return Math.round((done / total) * 100);
}

export function projectColumnBreakdown(project: LifeProject): { key: ProjectBoardStatus; label: string; count: number }[] {
    const cols = project.taskCountsByColumn ?? {};
    return PROJECT_BOARD_ORDER.filter((k) => k !== 'archived').map((key) => ({
        key,
        label: PROJECT_BOARD_COLUMNS[key].label,
        count: Number(cols[key] ?? 0)
    }));
}