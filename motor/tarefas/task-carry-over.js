import { normalizeTaskStatus } from './task-lifecycle.js';
import { addDays, dayKey, parseDayKey, startOfDayInLifeOS } from '../viagens/calendar-format.js';

/** Máximo de dias no passado que a agenda pinta para tarefa em carry com período. */
export const MAX_CARRY_AGENDA_DAYS = 21;

/** Só estica carry para atrasos recentes (evita backlog antigo encher o dia). */
export const MAX_CARRY_OVERDUE_DAYS = 14;

function dayOnly(raw) {
    if (raw == null || raw === '') return null;
    const s = String(raw).trim().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function dayKeyAdd(key, deltaDays) {
    const d = parseDayKey(key);
    if (!d) return key;
    return dayKey(addDays(d, deltaDays));
}

function isGoogleAgendaTask(task) {
    return task?.taskSource === 'google_calendar' || String(task?.id ?? '').startsWith('gcal:');
}

export function hadExplicitPeriod(task) {
    const start = dayOnly(task?.startDate);
    const due = dayOnly(task?.dueDate);
    return Boolean(start && due && start !== due);
}

/** Tarefa em aberto, atrasada recentemente, só tarefas do Meu Mundo (não Google). */
export function taskCarryOverActive(task, todayKey) {
    if (isGoogleAgendaTask(task)) return false;
    const status = normalizeTaskStatus(task?.status);
    if (status === 'feita' || status === 'nao') return false;
    const due = dayOnly(task?.dueDate);
    if (!due || !todayKey) return false;
    if (due >= todayKey) return false;
    const oldest = dayKeyAdd(todayKey, -MAX_CARRY_OVERDUE_DAYS);
    return due >= oldest;
}

/** Chaves de dias na agenda (máx. 2 para atraso de um dia: vencimento + hoje). */
export function taskAgendaDayKeysForCarry(task, todayKey) {
    if (!taskCarryOverActive(task, todayKey)) return null;
    const due = dayOnly(task.dueDate);
    if (!due) return null;
    if (!hadExplicitPeriod(task)) {
        return due < todayKey ? [due, todayKey] : [due];
    }
    const span = taskEffectiveSpan(task, todayKey);
    if (!span) return null;
    const keys = [];
    let d = startOfDayInLifeOS(span.lo);
    const end = startOfDayInLifeOS(span.hi);
    let guard = 0;
    while (!Number.isNaN(d.getTime()) && !Number.isNaN(end.getTime()) && d.getTime() <= end.getTime() && guard++ < MAX_CARRY_AGENDA_DAYS) {
        keys.push(dayKey(d));
        d = addDays(d, 1);
    }
    return keys;
}

/** Intervalo para rótulo de período nos cards. */
export function taskEffectiveSpan(task, todayKey) {
    if (isGoogleAgendaTask(task)) {
        const due = dayOnly(task?.dueDate);
        const start = dayOnly(task?.startDate);
        if (!due && !start) return null;
        const lo = start || due;
        const hi = due || start;
        return lo <= hi ? { lo, hi } : { lo: hi, hi: lo };
    }

    const due = dayOnly(task?.dueDate);
    const start = dayOnly(task?.startDate);
    if (!due && !start) return null;

    let lo = start || due;
    let hi = due || start;
    if (lo > hi) {
        const swap = lo;
        lo = hi;
        hi = swap;
    }

    if (!taskCarryOverActive(task, todayKey)) {
        return { lo, hi };
    }

    if (!hadExplicitPeriod(task)) {
        return { lo: due, hi: todayKey };
    }

    hi = todayKey;
    const capLo = dayKeyAdd(todayKey, -(MAX_CARRY_AGENDA_DAYS - 1));
    if (lo < capLo) lo = capLo;
    return { lo, hi };
}

/** Desativado por padrão no fetch — evita reescrever prazos em massa. */
export function taskCarryOverDbPatch(task, todayKey) {
    if (!taskCarryOverActive(task, todayKey)) return null;
    return null;
}

/** Ao marcar feita: congela período do prazo planejado até o dia da conclusão. */
export function taskCarryOverOnComplete(task, todayKey) {
    if (isGoogleAgendaTask(task)) return {};
    const due = dayOnly(task?.dueDate);
    if (!due) return { dueDate: todayKey };
    if (due > todayKey) return {};

    const start = dayOnly(task?.startDate);
    const lo = start && start <= due ? start : due;
    if (lo === todayKey) return { startDate: null, dueDate: todayKey };
    return { startDate: lo, dueDate: todayKey };
}