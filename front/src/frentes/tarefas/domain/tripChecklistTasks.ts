import type { Trip } from '../../viagens/types';
import { checkDueOn, isCheckDone } from '../../viagens/domain/tripChecklistUtils';
import type { LifeTask } from '../types';

export const TRIP_CHECKLIST_TASK_PREFIX = 'trip-check:';

export function isTripChecklistTaskId(id: string): boolean {
    return id.startsWith(TRIP_CHECKLIST_TASK_PREFIX);
}

export function parseTripChecklistTaskId(id: string): { tripId: string; checkId: string } | null {
    if (!isTripChecklistTaskId(id)) return null;
    const rest = id.slice(TRIP_CHECKLIST_TASK_PREFIX.length);
    const sep = rest.indexOf(':');
    if (sep < 1) return null;
    return { tripId: rest.slice(0, sep), checkId: rest.slice(sep + 1) };
}

export function tripChecklistToLifeTasks(trips: Trip[], viagensCategoryId: string): LifeTask[] {
    const out: LifeTask[] = [];
    for (const trip of trips) {
        const checks = trip.payload?.checks ?? [];
        const tripTitle = trip.title?.trim() || 'Viagem';
        for (const c of checks) {
            const title = c.title?.trim();
            if (!title) continue;
            const dueRaw = checkDueOn(c);
            const dueDate = dueRaw ? dueRaw.slice(0, 10) : null;
            const done = isCheckDone(c);
            const subtasks = Array.isArray(c.subtasks)
                ? c.subtasks
                      .filter((s) => s && String(s.title ?? '').trim())
                      .map((s) => ({
                          id: String(s.id ?? `st-${c.id}-${s.title}`),
                          title: String(s.title),
                          done: Boolean(s.done)
                      }))
                : [];
            out.push({
                id: `${TRIP_CHECKLIST_TASK_PREFIX}${trip.id}:${c.id}`,
                title,
                categoryId: viagensCategoryId,
                categoryLabel: `Viagens · ${tripTitle}`,
                lifeCategory: 'mod_viagens',
                status: done ? 'feita' : 'a_fazer',
                priority: 'nenhuma',
                description: typeof c.notes === 'string' ? c.notes : '',
                subtasks,
                dueDate,
                taskSource: 'trip_checklist',
                tripId: trip.id,
                tripTitle
            });
        }
    }
    return out;
}