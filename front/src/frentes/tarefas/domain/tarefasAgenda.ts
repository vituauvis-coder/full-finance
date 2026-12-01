import { taskAgendaDayKeysForCarry, taskEffectiveSpan } from '@motor/tarefas/task-carry-over.js';
import { todayKey } from '../../../lib/calendarUi';
import type { LifeTask } from '../types';

export function toDateKey(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function parseLocalDate(key: string): Date {
    return new Date(`${key}T12:00:00`);
}

export function startOfWeekMonday(anchor: Date): Date {
    const d = new Date(anchor);
    d.setHours(12, 0, 0, 0);
    const dow = d.getDay();
    const diff = dow === 0 ? -6 : 1 - dow;
    d.setDate(d.getDate() + diff);
    return d;
}

export function addDays(date: Date, n: number): Date {
    const d = new Date(date);
    d.setDate(d.getDate() + n);
    return d;
}

export function weekDayKeys(weekStart: Date): string[] {
    return Array.from({ length: 7 }, (_, i) => toDateKey(addDays(weekStart, i)));
}

export function minutesFromTime(raw: string | null | undefined): number | null {
    if (!raw) return null;
    const m = String(raw).trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
}

export type AgendaRescheduleAnchor = {
    dayKey: string;
    startMin: number;
    endMin: number;
    allDay: boolean;
};

export type AgendaTaskSlot = {
    task: LifeTask;
    dayKey: string;
    startMin: number;
    endMin: number;
    allDay: boolean;
};

function taskSpanBounds(task: LifeTask, refDay = todayKey()): { lo: string; hi: string } | null {
    return taskEffectiveSpan(task, refDay);
}

export function taskAgendaDayKeys(task: LifeTask, refDay = todayKey()): string[] {
    if (task.taskSource === 'google_calendar') {
        const due = task.dueDate ? String(task.dueDate).slice(0, 10) : '';
        return due ? [due] : [];
    }

    const carryKeys = taskAgendaDayKeysForCarry(task, refDay);
    if (carryKeys?.length) return carryKeys;

    const span = taskSpanBounds(task, refDay);
    if (!span) return [];
    const keys: string[] = [];
    let d = parseLocalDate(span.lo);
    const end = parseLocalDate(span.hi);
    let guard = 0;
    while (d.getTime() <= end.getTime() && guard++ < 400) {
        keys.push(toDateKey(d));
        d = addDays(d, 1);
    }
    return keys;
}

export function scheduleTaskOnAgenda(task: LifeTask, dayKey: string): AgendaTaskSlot | null {
    const span = taskSpanBounds(task);
    if (!span || dayKey < span.lo || dayKey > span.hi) return null;

    const multi = span.lo !== span.hi;
    if (multi && dayKey !== span.lo && dayKey !== span.hi) {
        return { task, dayKey, startMin: 0, endMin: 24 * 60, allDay: true };
    }

    const startMin = minutesFromTime(task.dueTimeStart);
    const endMin = minutesFromTime(task.dueTimeEnd);
    if (startMin == null) {
        return { task, dayKey, startMin: 8 * 60, endMin: 9 * 60, allDay: true };
    }
    const endSlot = endMin != null && endMin > startMin ? endMin : startMin + 60;
    return { task, dayKey, startMin, endMin: endSlot, allDay: false };
}

export function tasksForMonth(tasks: LifeTask[], monthAnchor: Date): AgendaTaskSlot[] {
    const monthKeys = new Set(
        monthMatrix(monthAnchor)
            .filter((c) => c.inMonth)
            .map((c) => c.key)
    );
    const out: AgendaTaskSlot[] = [];
    for (const task of tasks) {
        for (const key of taskAgendaDayKeys(task)) {
            if (!monthKeys.has(key)) continue;
            const slot = scheduleTaskOnAgenda(task, key);
            if (slot) out.push(slot);
        }
    }
    return out.sort(
        (a, b) =>
            a.dayKey.localeCompare(b.dayKey) ||
            a.startMin - b.startMin ||
            a.task.title.localeCompare(b.task.title, 'pt-BR')
    );
}

export function tasksForWeek(tasks: LifeTask[], weekStart: Date): AgendaTaskSlot[] {
    const keys = new Set(weekDayKeys(weekStart));
    const out: AgendaTaskSlot[] = [];
    for (const task of tasks) {
        for (const key of taskAgendaDayKeys(task)) {
            if (!keys.has(key)) continue;
            const slot = scheduleTaskOnAgenda(task, key);
            if (slot) out.push(slot);
        }
    }
    return out.sort((a, b) => a.startMin - b.startMin || a.task.title.localeCompare(b.task.title));
}

export function categoryHoursThisWeek(
    slots: AgendaTaskSlot[],
    categoryId: string | null
): number {
    let minutes = 0;
    for (const s of slots) {
        if (categoryId && s.task.categoryId !== categoryId) continue;
        minutes += Math.max(15, s.endMin - s.startMin);
    }
    return Math.round((minutes / 60) * 10) / 10;
}

export function monthMatrix(anchor: Date): { key: string; inMonth: boolean; isToday: boolean }[] {
    const today = toDateKey(new Date());
    const y = anchor.getFullYear();
    const m = anchor.getMonth();
    const first = new Date(y, m, 1, 12);
    const start = startOfWeekMonday(first);
    const cells: { key: string; inMonth: boolean; isToday: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
        const d = addDays(start, i);
        const key = toDateKey(d);
        cells.push({ key, inMonth: d.getMonth() === m, isToday: key === today });
    }
    return cells;
}

export const AGENDA_HOUR_START = 7;
export const AGENDA_HOUR_END = 20;
export const AGENDA_SLOT_PX = 52;

export function topForMinutes(min: number): number {
    const clamped = Math.max(AGENDA_HOUR_START * 60, Math.min(AGENDA_HOUR_END * 60, min));
    return ((clamped - AGENDA_HOUR_START * 60) / 60) * AGENDA_SLOT_PX;
}

/** Posição vertical da linha “agora” no canvas (null se fora do horário exibido). */
export function nowLineTopPx(at: Date = new Date()): number | null {
    const min = at.getHours() * 60 + at.getMinutes();
    const start = AGENDA_HOUR_START * 60;
    const end = AGENDA_HOUR_END * 60;
    if (min < start || min > end) return null;
    return ((min - start) / 60) * AGENDA_SLOT_PX;
}

export function heightForSlot(startMin: number, endMin: number): number {
    const mins = Math.max(30, endMin - startMin);
    return (mins / 60) * AGENDA_SLOT_PX;
}

export function isSameWeek(a: Date, weekStart: Date): boolean {
    const b = startOfWeekMonday(a);
    return toDateKey(b) === toDateKey(weekStart);
}

export function todayTasksPinned(tasks: LifeTask[], limit = 3): LifeTask[] {
    const today = toDateKey(new Date());
    return tasks
        .filter((t) => t.dueDate && String(t.dueDate).slice(0, 10) === today)
        .filter((t) => t.status !== 'feita' && t.status !== 'nao')
        .slice(0, limit);
}

/** Tarefas com vencimento hoje, ordenadas por horário (dia inteiro por último entre pendentes). */
export function todayAgendaTasks(tasks: LifeTask[], limit = 20): LifeTask[] {
    const today = toDateKey(new Date());
    const isDone = (t: LifeTask) => t.status === 'feita' || t.status === 'nao';
    return tasks
        .filter((t) => t.dueDate && String(t.dueDate).slice(0, 10) === today)
        .sort((a, b) => {
            const da = isDone(a);
            const db = isDone(b);
            if (da !== db) return da ? 1 : -1;
            const ta = minutesFromTime(a.dueTimeStart) ?? 24 * 60;
            const tb = minutesFromTime(b.dueTimeStart) ?? 24 * 60;
            if (ta !== tb) return ta - tb;
            return a.title.localeCompare(b.title, 'pt-BR');
        })
        .slice(0, limit);
}

export function formatTaskTimeWindow(task: LifeTask): string {
    if (task.dueTimeStart) {
        return task.dueTimeEnd ? `${task.dueTimeStart} – ${task.dueTimeEnd}` : task.dueTimeStart;
    }
    return 'Dia inteiro';
}

export function tasksWithoutDate(tasks: LifeTask[]): LifeTask[] {
    return tasks.filter((t) => !t.dueDate).slice(0, 8);
}

export function tasksSchedulable(tasks: LifeTask[]): LifeTask[] {
    return tasks.filter((t) => t.status !== 'feita' && t.status !== 'nao');
}

export const AGENDA_DRAG_SNAP_MIN = 15;

export function snapAgendaMinutes(min: number, snapMinutes = AGENDA_DRAG_SNAP_MIN): number {
    const start = AGENDA_HOUR_START * 60;
    const end = AGENDA_HOUR_END * 60;
    const snapped = Math.round(min / snapMinutes) * snapMinutes;
    return Math.max(start, Math.min(end - snapMinutes, snapped));
}

export function minutesFromCanvasOffsetY(
    offsetY: number,
    canvasHeightPx: number,
    snapMinutes = AGENDA_DRAG_SNAP_MIN
): number {
    const spanMin = (AGENDA_HOUR_END - AGENDA_HOUR_START) * 60;
    const ratio = Math.max(0, Math.min(1, offsetY / Math.max(canvasHeightPx, 1)));
    const raw = AGENDA_HOUR_START * 60 + ratio * spanMin;
    return snapAgendaMinutes(raw, snapMinutes);
}

export function snapMinutesFromCanvasClick(
    offsetY: number,
    canvasHeightPx: number,
    snapMinutes = 30
): number {
    return minutesFromCanvasOffsetY(offsetY, canvasHeightPx, snapMinutes);
}

export function formatMinutesAsTime(totalMin: number): string {
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function endMinutesDefault(startMin: number, durationMin = 60): number {
    return Math.min(AGENDA_HOUR_END * 60, startMin + durationMin);
}

export function formatAgendaSlotLabel(dayKey: string, startMin: number, endMin: number): string {
    const d = parseLocalDate(dayKey);
    const day = new Intl.DateTimeFormat('pt-BR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long'
    }).format(d);
    return `${day} · ${formatMinutesAsTime(startMin)} – ${formatMinutesAsTime(endMin)}`;
}