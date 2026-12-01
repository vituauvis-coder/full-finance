import { apiFetch } from '../../../lib/http';

export type GoogleAgendaKind = 'meeting_lock' | 'google_event' | 'google_task';

export type GoogleCalendarStatus = {
    configured: boolean;
    connected: boolean;
    targetCalendarId: string | null;
    connectedAt: string | null;
    exportByCategory?: boolean;
    categoryExportCalendars?: Record<string, string>;
};

export type GoogleImportedEvent = {
    calendarId: string;
    googleEventId: string;
    calendarSummary: string | null;
    title: string;
    startsAt: string;
    endsAt: string;
    allDay: boolean;
    linkedSourceType: string | null;
    linkedSourceId: string | null;
    meetingLock?: boolean;
    agendaKind?: GoogleAgendaKind;
};

export function fetchGoogleCalendarStatus() {
    return apiFetch<GoogleCalendarStatus>('/api/integrations/google-calendar/status');
}

export function fetchGoogleCalendarAuthUrl() {
    return apiFetch<{ url: string }>('/api/integrations/google-calendar/auth');
}

export function disconnectGoogleCalendar() {
    return apiFetch<{ ok: boolean }>('/api/integrations/google-calendar/disconnect', { method: 'POST' });
}

export function syncGoogleCalendar() {
    return apiFetch<{
        ok: boolean;
        exported?: number;
        exportFailed?: number;
        exportCandidates?: number;
        imported?: number;
    }>(
        '/api/integrations/google-calendar/sync',
        { method: 'POST' }
    );
}

export function fetchGoogleCalendarEvents() {
    return apiFetch<{
        events: GoogleImportedEvent[];
        eventCategoryOverrides?: Record<string, string>;
        eventKindOverrides?: Record<string, GoogleAgendaKind>;
        eventPriorityOverrides?: Record<string, string>;
        calendarKindMap?: Record<string, GoogleAgendaKind>;
        range?: { from: string; to: string };
    }>('/api/integrations/google-calendar/events');
}

export function saveGoogleEventKind(calendarId: string, googleEventId: string, agendaKind: GoogleAgendaKind | null) {
    return apiFetch<{ ok: boolean; eventKindOverrides: Record<string, GoogleAgendaKind> }>(
        '/api/integrations/google-calendar/event-kind',
        {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ calendarId, googleEventId, agendaKind })
        }
    );
}

export function saveGoogleCalendarKindMappings(mappings: Record<string, GoogleAgendaKind | 'auto' | '' | null>) {
    return apiFetch<{ ok: boolean; calendarKinds: Record<string, GoogleAgendaKind> }>(
        '/api/integrations/google-calendar/calendar-kinds',
        {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mappings })
        }
    );
}

export function setGoogleExportByCategory(enabled: boolean) {
    return apiFetch<{ ok: boolean; exportByCategory: boolean }>(
        '/api/integrations/google-calendar/export-by-category',
        {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled })
        }
    );
}

export function ensureGoogleExportCalendars() {
    return apiFetch<{ ok: boolean; categoryExportCalendars: Record<string, string> }>(
        '/api/integrations/google-calendar/ensure-export-calendars',
        { method: 'POST' }
    );
}

export function saveGoogleEventAgendaPrefs(
    calendarId: string,
    googleEventId: string,
    prefs: { categoryId?: string | null; priority?: string | null }
) {
    return apiFetch<{
        ok: boolean;
        eventCategoryOverrides: Record<string, string>;
        eventPriorityOverrides?: Record<string, string>;
    }>('/api/integrations/google-calendar/event-area', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ calendarId, googleEventId, ...prefs })
    });
}

export function saveGoogleEventArea(calendarId: string, googleEventId: string, categoryId: string | null) {
    return saveGoogleEventAgendaPrefs(calendarId, googleEventId, { categoryId });
}

export type GoogleCalendarMeta = {
    id: string;
    summary: string;
    primary?: boolean;
    backgroundColor?: string | null;
};

export function fetchGoogleCalendarList() {
    return apiFetch<{
        calendars: GoogleCalendarMeta[];
        mappings: Record<string, string>;
        calendarKinds?: Record<string, GoogleAgendaKind>;
    }>('/api/integrations/google-calendar/calendars');
}

export function saveGoogleCalendarAreaMappings(mappings: Record<string, string | null>) {
    return apiFetch<{ ok: boolean; mappings: Record<string, string> }>(
        '/api/integrations/google-calendar/calendar-areas',
        {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mappings })
        }
    );
}