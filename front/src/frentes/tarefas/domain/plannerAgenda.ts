import { isGoogleMeetingLockTask, isWorkCalendarMeetingForPlanner } from './googleCalendarAgenda';
import { taskCategoryColor } from './tarefasHome';
import { minutesFromTime, scheduleTaskOnAgenda, taskAgendaDayKeys, type AgendaTaskSlot } from './tarefasAgenda';
import { normalizeTaskPriority } from './taskPriority';
import { normalizeTaskStatus } from './taskStatuses';
import type { LifeTask, LifeTaskCategory } from '../types';

export type PlannerDayCategorySlice = {
    key: string;
    label: string;
    color: string;
    minutes: number;
};

const PRIORITY_WEIGHT: Record<string, number> = {
    alta: 30,
    media: 20,
    baixa: 10,
    nenhuma: 0
};

const PRIORITY_RANK: Record<string, number> = {
    alta: 3,
    media: 2,
    baixa: 1,
    nenhuma: 0
};

const NO_DUE_SORT_KEY = '9999-99-99';

function taskDueSortKey(task: LifeTask): string {
    const due = task.dueDate ? String(task.dueDate).slice(0, 10) : '';
    const start = task.startDate ? String(task.startDate).slice(0, 10) : '';
    return due || start || NO_DUE_SORT_KEY;
}

function isEligibleTopPriorityTask(task: LifeTask): boolean {
    if (normalizeTaskStatus(task.status) === 'feita') return false;
    if (isGoogleMeetingLockTask(task)) return false;
    if (isWorkCalendarMeetingForPlanner(task)) return false;
    return normalizeTaskPriority(task.priority) !== 'nenhuma';
}

export function compareTopPriorityTasks(a: LifeTask, b: LifeTask): number {
    const pa = PRIORITY_RANK[normalizeTaskPriority(a.priority)] ?? 0;
    const pb = PRIORITY_RANK[normalizeTaskPriority(b.priority)] ?? 0;
    if (pb !== pa) return pb - pa;
    const dueCmp = taskDueSortKey(a).localeCompare(taskDueSortKey(b));
    if (dueCmp !== 0) return dueCmp;
    return a.title.localeCompare(b.title, 'pt-BR');
}

export function tasksOnDay(tasks: LifeTask[], dayKey: string): LifeTask[] {
    return tasks.filter((t) => taskAgendaDayKeys(t).includes(dayKey));
}

export function scorePlannerUrgency(task: LifeTask): number {
    if (normalizeTaskStatus(task.status) === 'feita') return -1000;
    let score = PRIORITY_WEIGHT[normalizeTaskPriority(task.priority)] ?? 0;
    if (task.agendaDisplay === 'google_task') score += 6;
    if (isGoogleMeetingLockTask(task)) score -= 40;
    const start = minutesFromTime(task.dueTimeStart);
    if (start != null) {
        score += 8;
        score += Math.max(0, 18 - Math.floor(start / 60));
    }
    if (!task.dueTimeStart) score += 2;
    return score;
}

/** Top 3 tarefas com prioridade definida (alta → média → baixa); empate por prazo mais próximo. */
export function plannerTopThree(tasks: LifeTask[], _dayKey?: string): LifeTask[] {
    void _dayKey;
    return tasks
        .filter(isEligibleTopPriorityTask)
        .sort(compareTopPriorityTasks)
        .slice(0, 3);
}

export function plannerChecklist(
    tasks: LifeTask[],
    dayKey: string,
    excludeIds: ReadonlySet<string>
): LifeTask[] {
    return tasksOnDay(tasks, dayKey)
        .filter((t) => {
            if (excludeIds.has(t.id)) return false;
            if (isGoogleMeetingLockTask(t)) return false;
            const slot = scheduleTaskOnAgenda(t, dayKey);
            if (!slot) return false;
            if (normalizeTaskStatus(t.status) === 'feita') return false;
            return slot.allDay || !t.dueTimeStart;
        })
        .sort(
            (a, b) =>
                scorePlannerUrgency(b) - scorePlannerUrgency(a) ||
                a.title.localeCompare(b.title, 'pt-BR')
        );
}

export function dayActivityCount(tasks: LifeTask[], dayKey: string): number {
    return tasksOnDay(tasks, dayKey).filter((t) => !isGoogleMeetingLockTask(t)).length;
}

/** Soma minutos agendados por categoria (apenas blocos com horário). */
export function plannerDayCategoryTimeSlices(
    slots: AgendaTaskSlot[],
    categories: LifeTaskCategory[]
): PlannerDayCategorySlice[] {
    const bucket = new Map<string, PlannerDayCategorySlice>();
    for (const slot of slots) {
        if (slot.allDay) continue;
        const minutes = Math.max(0, slot.endMin - slot.startMin);
        if (minutes <= 0) continue;
        const task = slot.task;
        const key = task.categoryId ?? '__none';
        const existing = bucket.get(key);
        if (existing) {
            existing.minutes += minutes;
            continue;
        }
        const label =
            task.categoryLabel ?? categories.find((c) => c.id === task.categoryId)?.label ?? 'Sem área';
        bucket.set(key, {
            key,
            label,
            color: taskCategoryColor(task, categories),
            minutes
        });
    }
    return [...bucket.values()].sort((a, b) => b.minutes - a.minutes || a.label.localeCompare(b.label, 'pt-BR'));
}

export function formatPlannerMinutesBrief(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h > 0 && m > 0) return `${h}h ${m}min`;
    if (h > 0) return `${h}h`;
    return `${m}min`;
}