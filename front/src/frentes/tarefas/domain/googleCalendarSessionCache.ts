import type { GoogleAgendaKind, GoogleCalendarMeta, GoogleCalendarStatus, GoogleImportedEvent } from '../api/googleCalendar';

export type GoogleCalendarSessionSnapshot = {
    status: GoogleCalendarStatus | null;
    events: GoogleImportedEvent[];
    calendars: GoogleCalendarMeta[];
    calendarAreaMap: Record<string, string>;
    calendarKindMap: Record<string, GoogleAgendaKind>;
    eventCategoryOverrides: Record<string, string>;
    eventPriorityOverrides: Record<string, string>;
    eventKindOverrides: Record<string, GoogleAgendaKind>;
};

const emptySnapshot = (): GoogleCalendarSessionSnapshot => ({
    status: null,
    events: [],
    calendars: [],
    calendarAreaMap: {},
    calendarKindMap: {},
    eventCategoryOverrides: {},
    eventPriorityOverrides: {},
    eventKindOverrides: {}
});

let sessionSnapshot: GoogleCalendarSessionSnapshot | null = null;

export function readGoogleCalendarSession(): GoogleCalendarSessionSnapshot | null {
    return sessionSnapshot;
}

export function writeGoogleCalendarSession(partial: Partial<GoogleCalendarSessionSnapshot>) {
    sessionSnapshot = { ...emptySnapshot(), ...sessionSnapshot, ...partial };
}

export function clearGoogleCalendarSession() {
    sessionSnapshot = null;
}