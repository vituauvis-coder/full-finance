/** Classificação de eventos importados do Google para a agenda Meu Mundo. */

export const MEETING_BUSY_TITLES = new Set([
    'busy',
    'ocupado',
    'indisponível',
    'indisponivel',
    'bloqueado',
    'reserved',
    'foco',
    'focus time',
    'tempo de foco',
    'tempo bloqueado',
    'em reunião',
    'em reuniao',
    '(sem título)',
    '(sem titulo)',
    'sem título',
    'sem titulo'
]);

export const GOOGLE_AGENDA_KIND = {
    MEETING_LOCK: 'meeting_lock',
    EVENT: 'google_event',
    TASK: 'google_task'
};

const MEETING_CALENDAR_PATTERN = /reuni|meeting|ocupad|trabalho/i;
const TASK_TITLE_PATTERN = /prazo|tarefa|entregar|deadline|enviar|entrega|vencimento|vencer/i;

export function looksLikeCalendarEmail(summary) {
    return typeof summary === 'string' && summary.includes('@');
}

export function isMeetingCalendarName(summary) {
    if (!summary || looksLikeCalendarEmail(summary)) return false;
    return MEETING_CALENDAR_PATTERN.test(summary);
}

export function hasMeaningfulGoogleTitle(rawTitle) {
    const title = String(rawTitle ?? '').trim();
    if (!title) return false;
    const lower = title.toLowerCase();
    if (MEETING_BUSY_TITLES.has(lower)) return false;
    if (/^\(sem\s+t[ií]tulo\)$/i.test(title)) return false;
    return true;
}

export function displayGoogleAgendaTitle(rawTitle, calendarSummary, kind) {
    if (hasMeaningfulGoogleTitle(rawTitle)) return String(rawTitle).trim();
    if (kind === GOOGLE_AGENDA_KIND.MEETING_LOCK) return defaultMeetingLockTitle(calendarSummary);
    return resolveGoogleAgendaTitle({ summary: rawTitle }, calendarSummary, kind);
}

/**
 * @param {object} ev Evento bruto da API Google
 * @param {string|undefined|null} calendarSummary Nome legível do calendário
 */
export function isMeetingLockGoogleEvent(ev, calendarSummary) {
    const type = ev.eventType;
    if (type && ['focusTime', 'workingLocation', 'outOfOffice'].includes(type)) return true;
    const title = (ev.summary ?? '').trim();
    const lower = title.toLowerCase();
    const timed = timedEvent(ev);
    if (!title || MEETING_BUSY_TITLES.has(lower)) {
        if (isMeetingCalendarName(calendarSummary)) return true;
        if (looksLikeCalendarEmail(calendarSummary) && timed) return true;
        return false;
    }
    const vis = ev.visibility;
    const hasAttendees = (ev.attendees?.length ?? 0) > 0;
    const workCalendar =
        looksLikeCalendarEmail(calendarSummary) || isMeetingCalendarName(calendarSummary);
    if ((vis === 'private' || vis === 'confidential') && timed && workCalendar) {
        if (!hasMeaningfulGoogleTitle(title)) return true;
        if (hasAttendees) return true;
    }
    if (isMeetingCalendarName(calendarSummary) && !hasMeaningfulGoogleTitle(title)) return true;
    return false;
}

export function defaultMeetingLockTitle(calendarSummary) {
    const human = humanCalendarLabel(calendarSummary);
    if (human) {
        if (/trabalho/i.test(human)) return human;
        if (/reuni/i.test(human)) return 'Reuniões · Trabalho';
        return human;
    }
    return 'Reuniões · Trabalho';
}

export function looksLikeGoogleAgendaTask(ev, calendarSummary) {
    if (isMeetingLockGoogleEvent(ev, calendarSummary)) return false;
    const title = String(ev.summary ?? '').trim();
    if (!hasMeaningfulGoogleTitle(title)) return false;
    if (isMeetingCalendarName(calendarSummary)) return false;
    if (TASK_TITLE_PATTERN.test(title)) return true;
    if (ev.transparency === 'transparent' && timedEvent(ev)) return true;
    return false;
}

function timedEvent(ev) {
    return Boolean(ev.start?.dateTime);
}

/**
 * @returns {'meeting_lock'|'google_event'|'google_task'}
 */
export function classifyGoogleAgendaKind(ev, calendarSummary) {
    if (isMeetingLockGoogleEvent(ev, calendarSummary)) return GOOGLE_AGENDA_KIND.MEETING_LOCK;
    if (looksLikeGoogleAgendaTask(ev, calendarSummary)) return GOOGLE_AGENDA_KIND.TASK;
    return GOOGLE_AGENDA_KIND.EVENT;
}

export function resolveGoogleAgendaTitle(ev, calendarSummary, kind) {
    const raw = String(ev.summary ?? '').trim();
    if (hasMeaningfulGoogleTitle(raw)) return raw;
    if (kind === GOOGLE_AGENDA_KIND.MEETING_LOCK) {
        return defaultMeetingLockTitle(calendarSummary);
    }
    if (calendarSummary && !looksLikeCalendarEmail(calendarSummary)) return calendarSummary;
    return 'Evento';
}

/** Rótulo humano para ícone (nunca e-mail). */
export function humanCalendarLabel(calendarSummary) {
    if (!calendarSummary || looksLikeCalendarEmail(calendarSummary)) return null;
    return calendarSummary;
}

/** Nome curto para UI (e-mails viram «nome@…»). */
export function displayGoogleCalendarName(calendarSummary) {
    const s = String(calendarSummary ?? '').trim();
    if (!s) return 'Calendário Google';
    if (!looksLikeCalendarEmail(s)) return s;
    const [local, domain] = s.split('@');
    if (!domain) return s;
    const shortDomain = domain.length > 12 ? `${domain.slice(0, 10)}…` : domain;
    return `${local}@${shortDomain}`;
}