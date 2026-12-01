import { findCategoryByKind } from './fixedCategories';
import { normalizeTaskStatus } from './taskStatuses';
import { TASK_STATUSES } from './taskStatuses';
import type { LifeTask, LifeTaskCategory } from '../types';

export function normalizeLifeTask(task: LifeTask): LifeTask {
    return {
        ...task,
        status: normalizeTaskStatus(task.status),
        subtasks: Array.isArray(task.subtasks) ? task.subtasks : [],
        subtasksDone: task.subtasksDone ?? task.subtasks.filter((s) => s.done).length,
        subtasksTotal: task.subtasksTotal ?? task.subtasks.length
    };
}

const DUE_FMT = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });

export function formatTarefaDueChip(task: LifeTask): string | null {
    if (!task.dueDate) return null;
    const d = new Date(`${task.dueDate}T12:00:00`);
    if (Number.isNaN(d.getTime())) return null;
    let label = DUE_FMT.format(d);
    if (task.dueTimeStart) {
        label += ` · ${task.dueTimeStart}`;
        if (task.dueTimeEnd) label += ` - ${task.dueTimeEnd}`;
    }
    return label;
}

export function projetosCategoryColor(categories: LifeTaskCategory[]): string {
    const projetos = findCategoryByKind(categories, 'projetos');
    return projetos?.color?.trim() || '#a8a8ad';
}

export function taskCategoryColor(task: LifeTask, categories: LifeTaskCategory[]): string {
    if (task.categoryId) {
        const byId = categories.find((c) => c.id === task.categoryId);
        if (byId?.color) return byId.color;
    }
    if (task.projectId) {
        const projetos = findCategoryByKind(categories, 'projetos');
        if (projetos?.color) return projetos.color;
    }
    if (task.taskSource === 'trip_checklist') {
        const viagens = findCategoryByKind(categories, 'viagens');
        if (viagens?.color) return viagens.color;
    }
    if (task.lifeCategory) {
        const bySlug = categories.find((c) => c.slug === task.lifeCategory);
        if (bySlug?.color) return bySlug.color;
    }
    if (task.agendaDisplay === 'meeting_lock' || task.lifeCategory === 'mod_trabalho') {
        const trabalho = categories.find((c) => c.slug === 'mod_trabalho');
        if (trabalho?.color) return trabalho.color;
        return '#8b93a8';
    }
    if (task.categoryColor) return task.categoryColor;
    return '#a8a8ad';
}

export function taskStatusLabel(status: string): string {
    return TASK_STATUSES[normalizeTaskStatus(status)].label;
}