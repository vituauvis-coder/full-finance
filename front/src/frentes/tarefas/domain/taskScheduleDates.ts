import { taskCarryOverActive, taskEffectiveSpan } from '@motor/tarefas/task-carry-over.js';
import { formatDateCompactPt, todayKey } from '../../../lib/calendarUi';
import type { LifeTask } from '../types';

export function taskRangeKeys(startDate: string, dueDate: string): { lo: string; hi: string } | null {
    const end = dueDate.trim().slice(0, 10);
    const start = startDate.trim().slice(0, 10);
    const lo = start || end;
    const hi = end || start;
    if (!lo || !hi) return null;
    return lo <= hi ? { lo, hi } : { lo: hi, hi: lo };
}

/** Salva: um dia só → só dueDate; período → startDate + dueDate. */
export function scheduleDatesForApi(startDate: string, dueDate: string): {
    startDate: string | null;
    dueDate: string | null;
} {
    const span = taskRangeKeys(startDate, dueDate);
    if (!span) return { startDate: null, dueDate: null };
    if (span.lo === span.hi) return { startDate: null, dueDate: span.hi };
    return { startDate: span.lo, dueDate: span.hi };
}

/** Rótulo compacto do período para cards (agenda, top 3, etc.). */
export function formatTaskPeriodOnCard(
    task: Pick<LifeTask, 'startDate' | 'dueDate' | 'status'>,
    day = todayKey()
): string | null {
    const span = taskEffectiveSpan(task, day);
    if (!span) return null;
    if (span.lo !== span.hi) {
        return `${formatDateCompactPt(span.lo)} – ${formatDateCompactPt(span.hi)}`;
    }
    return formatDateCompactPt(span.lo);
}

export function taskCarryOverVisible(
    task: Pick<LifeTask, 'startDate' | 'dueDate' | 'status' | 'id' | 'taskSource'>,
    day = todayKey()
): boolean {
    if (task.taskSource === 'google_calendar') return false;
    const due = task.dueDate ? String(task.dueDate).slice(0, 10) : '';
    if (!due || due >= day) return false;
    return taskCarryOverActive(task, day) && day === todayKey() && due < day;
}

export function schedulePickerFromTask(startDate?: string | null, dueDate?: string | null): {
    from: string;
    to: string;
} {
    const start = startDate ? String(startDate).slice(0, 10) : '';
    const end = dueDate ? String(dueDate).slice(0, 10) : '';
    if (!start && !end) return { from: '', to: '' };
    if (start && end) return { from: start, to: end };
    return { from: start || end, to: end || start };
}