import {
    GOOGLE_AGENDA_KIND,
    defaultMeetingLockTitle,
    displayGoogleAgendaTitle,
    humanCalendarLabel,
    looksLikeCalendarEmail
} from '@motor/tarefas/google-agenda-classify.js';
import type { GoogleImportedEvent } from '../api/googleCalendar';
import type { LifeTask, LifeTaskCategory } from '../types';
import { normalizeTaskPriority } from './taskPriority';
import {
    type GoogleCalendarAreaMap,
    categoryById,
    inferGoogleCalendarCategory,
    resolveGoogleEventCategory,
    trabalhoCategory
} from './googleCalendarCategories';

export const GOOGLE_CAL_TASK_PREFIX = 'google-cal:';

export type GoogleAgendaDisplay = 'meeting_lock' | 'google_event' | 'google_task';

export type GoogleEventCategoryOverrides = Record<string, string>;
export type GoogleEventPriorityOverrides = Record<string, string>;
export type GoogleEventKindOverrides = Record<string, GoogleAgendaDisplay>;
export type GoogleCalendarKindMap = Record<string, GoogleAgendaDisplay>;

export const GOOGLE_AGENDA_KIND_LABELS: Record<GoogleAgendaDisplay, string> = {
    meeting_lock: 'Reunião (ocupação)',
    google_event: 'Evento',
    google_task: 'Tarefa'
};

export function googleEventOverrideKey(calendarId: string, googleEventId: string): string {
    return `${calendarId}::${googleEventId}`;
}

export function parseGoogleCalendarTaskId(id: string): { calendarId: string; googleEventId: string } | null {
    if (!id.startsWith(GOOGLE_CAL_TASK_PREFIX)) return null;
    const rest = id.slice(GOOGLE_CAL_TASK_PREFIX.length);
    const splitAt = rest.lastIndexOf(':');
    if (splitAt <= 0) return null;
    return { calendarId: rest.slice(0, splitAt), googleEventId: rest.slice(splitAt + 1) };
}

export function isGoogleCalendarTaskId(id: string): boolean {
    return id.startsWith(GOOGLE_CAL_TASK_PREFIX);
}

export function isGoogleMeetingLockTask(task: LifeTask): boolean {
    return task.agendaDisplay === 'meeting_lock';
}

/** Reuniões/ocupação de trabalho vindas do Google — fora do Top 3 do planner. */
export function isWorkCalendarMeetingForPlanner(task: LifeTask): boolean {
    if (task.agendaDisplay === 'meeting_lock') return true;
    if (task.taskSource !== 'google_calendar') return false;
    if (task.lifeCategory !== 'mod_trabalho') return false;
    if (task.agendaDisplay === 'google_event') return true;
    return false;
}

export function isGoogleAgendaTask(task: LifeTask): boolean {
    return task.agendaDisplay === 'google_task';
}

export function isGoogleReadOnlyEvent(task: LifeTask): boolean {
    return task.taskSource === 'google_calendar' && task.agendaDisplay === 'google_event';
}

export function isGoogleAgendaOverlayTask(task: LifeTask): boolean {
    return isGoogleCalendarTaskId(task.id);
}

function isoToDayKey(iso: string): string {
    return iso.slice(0, 10);
}

function isoToTime(iso: string): string | null {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    const h = String(d.getHours()).padStart(2, '0');
    const m = String(d.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
}

function normalizeAgendaKind(ev: GoogleImportedEvent): GoogleAgendaDisplay {
    const raw = ev.agendaKind;
    if (raw === GOOGLE_AGENDA_KIND.MEETING_LOCK || raw === 'meeting_lock') return 'meeting_lock';
    if (raw === GOOGLE_AGENDA_KIND.TASK || raw === 'google_task') return 'google_task';
    if (raw === GOOGLE_AGENDA_KIND.EVENT || raw === 'google_event') return 'google_event';
    if (ev.meetingLock) return 'meeting_lock';
    return 'google_event';
}

export function resolveAgendaKind(
    ev: GoogleImportedEvent,
    eventKindOverrides: GoogleEventKindOverrides = {},
    calendarKindMap: GoogleCalendarKindMap = {}
): GoogleAgendaDisplay {
    const key = googleEventOverrideKey(ev.calendarId, ev.googleEventId);
    const forced = eventKindOverrides[key];
    if (forced === 'meeting_lock' || forced === 'google_event' || forced === 'google_task') return forced;
    const fromCal = calendarKindMap[ev.calendarId];
    if (fromCal === 'meeting_lock' || fromCal === 'google_event' || fromCal === 'google_task') return fromCal;
    return normalizeAgendaKind(ev);
}

export function inferCategoryIdForGoogleEvent(
    calendarSummary: string | null | undefined,
    categories: LifeTaskCategory[]
): string | null {
    return inferGoogleCalendarCategory(calendarSummary, categories)?.id ?? null;
}

export function googleImportedToLifeTasks(
    events: GoogleImportedEvent[],
    categories: LifeTaskCategory[] = [],
    calendarAreaMap: GoogleCalendarAreaMap = {},
    eventCategoryOverrides: GoogleEventCategoryOverrides = {},
    eventKindOverrides: GoogleEventKindOverrides = {},
    calendarKindMap: GoogleCalendarKindMap = {},
    eventPriorityOverrides: GoogleEventPriorityOverrides = {}
): LifeTask[] {
    return events
        .filter((ev) => !ev.linkedSourceId)
        .map((ev) => {
            const dayKey = isoToDayKey(ev.startsAt);
            const start = ev.allDay ? null : isoToTime(ev.startsAt);
            const end = ev.allDay ? null : isoToTime(ev.endsAt);
            const kind = resolveAgendaKind(ev, eventKindOverrides, calendarKindMap);
            const rawTitle = ev.title?.trim() ?? '';
            const overrideId = eventCategoryOverrides[googleEventOverrideKey(ev.calendarId, ev.googleEventId)];
            const overrideCat = overrideId ? categoryById(categories, overrideId) : null;
            const matchedCat =
                overrideCat ??
                (kind === 'meeting_lock'
                    ? trabalhoCategory(categories) ?? null
                    : resolveGoogleEventCategory(
                          ev.calendarId,
                          ev.calendarSummary,
                          categories,
                          calendarAreaMap
                      ));
            const title =
                kind === 'meeting_lock'
                    ? defaultMeetingLockTitle(ev.calendarSummary ?? '')
                    : displayGoogleAgendaTitle(
                          rawTitle,
                          ev.calendarSummary ?? '',
                          kind === 'google_task' ? GOOGLE_AGENDA_KIND.TASK : GOOGLE_AGENDA_KIND.EVENT
                      );
            const humanCal = humanCalendarLabel(ev.calendarSummary);
            const priKey = googleEventOverrideKey(ev.calendarId, ev.googleEventId);
            const priority = eventPriorityOverrides[priKey]
                ? normalizeTaskPriority(eventPriorityOverrides[priKey])
                : 'nenhuma';

            return {
                id: `${GOOGLE_CAL_TASK_PREFIX}${ev.calendarId}:${ev.googleEventId}`,
                title,
                categoryLabel:
                    kind === 'meeting_lock'
                        ? undefined
                        : matchedCat?.label ?? (kind !== 'google_event' && humanCal ? humanCal : undefined),
                categoryId: matchedCat?.id ?? null,
                lifeCategory: matchedCat?.slug ?? (kind === 'meeting_lock' ? 'mod_trabalho' : 'google_calendar'),
                status: 'a_fazer',
                priority,
                description: '',
                subtasks: [],
                dueDate: dayKey,
                dueTimeStart: start,
                dueTimeEnd: end,
                taskSource: 'google_calendar',
                agendaDisplay: kind,
                googleCalendarLabel: ev.calendarSummary ?? undefined
            } satisfies LifeTask;
        });
}

export function mergeGoogleIntoAgendaTasks(
    base: LifeTask[],
    googleEvents: GoogleImportedEvent[],
    categories: LifeTaskCategory[] = [],
    calendarAreaMap: GoogleCalendarAreaMap = {},
    eventCategoryOverrides: GoogleEventCategoryOverrides = {},
    eventKindOverrides: GoogleEventKindOverrides = {},
    calendarKindMap: GoogleCalendarKindMap = {},
    eventPriorityOverrides: GoogleEventPriorityOverrides = {}
): LifeTask[] {
    if (!googleEvents.length) return base;
    return [
        ...base,
        ...googleImportedToLifeTasks(
            googleEvents,
            categories,
            calendarAreaMap,
            eventCategoryOverrides,
            eventKindOverrides,
            calendarKindMap,
            eventPriorityOverrides
        )
    ];
}

export function showCalendarSourceIcon(task: LifeTask): boolean {
    if (task.taskSource !== 'google_calendar') return false;
    if (!task.googleCalendarLabel) return true;
    return looksLikeCalendarEmail(task.googleCalendarLabel);
}