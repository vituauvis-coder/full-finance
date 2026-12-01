import {
    GOOGLE_CAL_PRIVATE_SOURCE,
    GOOGLE_CAL_PRIVATE_SOURCE_ID,
    GoogleCalendarSourceType,
    parseGoogleCalendarSourceId,
    splitGoogleCalendarSourceId
} from '../../motor/tarefas/google-calendar-keys.js';
import { fetchUserLifeTasks } from '../life-tasks.js';
import { fetchUserLifeTaskCategories } from '../life-task-categories.js';
import { fetchUserLifeProjects } from '../life-projects.js';
import { listTripsForUser } from '../trips-repository.js';
import { calendarApiForUser, ensureMeuMundoCalendar } from './client.js';
import { ensureCategoryExportCalendars, resolveExportCalendarId } from './export-calendars.js';
import {
    deleteEventLink,
    fetchImportedEventsForUser,
    getConnection,
    getEventLink,
    listEventLinkSourceIdsWithPrefix,
    replaceImportedEvents,
    touchConnection,
    upsertEventLink
} from './store.js';
import { getTripForUser } from '../trips-repository.js';
import { googleCalendarTimeZone } from './config.js';
import {
    classifyGoogleAgendaKind,
    GOOGLE_AGENDA_KIND,
    resolveGoogleAgendaTitle
} from '../../motor/tarefas/google-agenda-classify.js';

const TRIP_CHECK_PREFIX = 'trip-check:';

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withGoogleRetry(fn, { maxAttempts = 6 } = {}) {
    let lastErr;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
            return await fn();
        } catch (err) {
            lastErr = err;
            const code = err?.code;
            const msg = String(err?.message ?? err?.response?.data?.error?.message ?? '');
            const rateLimited = code === 429 || code === 403 && /rate limit|quota/i.test(msg);
            if (!rateLimited || attempt >= maxAttempts - 1) throw err;
            await sleep(750 * (attempt + 1));
        }
    }
    throw lastErr;
}

function parseDueDate(raw) {
    if (raw == null || raw === '') return null;
    const s = String(raw).trim().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function parseTimeSlot(raw) {
    if (raw == null || raw === '') return null;
    const s = String(raw).trim();
    if (/^\d{2}:\d{2}$/.test(s)) return s;
    if (/^\d{2}:\d{2}:\d{2}$/.test(s)) return s.slice(0, 5);
    return null;
}

function addDaysKey(dateKey, days) {
    const d = new Date(`${dateKey}T12:00:00`);
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function lifeTaskExportItem(task) {
    if (!task?.id) return null;
    const due = parseDueDate(task.dueDate);
    const start = parseDueDate(task.startDate);
    const anchor = due ?? start;
    if (!anchor) return null;
    let startKey = anchor;
    let endKey = anchor;
    if (start && due) {
        startKey = start <= due ? start : due;
        endKey = start <= due ? due : start;
    }
    const multiDay = startKey !== endKey;
    return {
        sourceType: GoogleCalendarSourceType.LIFE_TASK,
        sourceId: task.id,
        title: task.title,
        description: task.description ?? '',
        dueDate: startKey,
        dueDateEnd: multiDay ? endKey : undefined,
        dueTimeStart: multiDay ? null : parseTimeSlot(task.dueTimeStart),
        dueTimeEnd: multiDay ? null : parseTimeSlot(task.dueTimeEnd),
        status: task.status,
        categoryId: task.categoryId ?? null,
        multiDay
    };
}

function buildExportItems(tasks, trips, projects) {
    const items = [];
    for (const task of tasks) {
        const item = lifeTaskExportItem(task);
        if (item) items.push(item);
    }

    for (const trip of trips) {
        items.push(...tripCheckExportItems(trip));
    }

    for (const project of projects) {
        const item = lifeProjectExportItem(project);
        if (item) items.push(item);
    }

    return items;
}

function lifeProjectExportItem(project) {
    if (!project || project.archived) return null;
    const start = parseDueDate(project.startDate);
    const end = parseDueDate(project.dueDate);
    const due = start ?? end;
    if (!due) return null;
    const startKey = start && end && start > end ? end : start ?? end;
    const endKey = start && end && start > end ? start : end ?? start ?? due;
    return {
        sourceType: GoogleCalendarSourceType.LIFE_PROJECT,
        sourceId: project.id,
        title: `Projeto: ${project.title}`,
        description: project.description ?? '',
        dueDate: startKey,
        dueDateEnd: endKey,
        dueTimeStart: null,
        dueTimeEnd: null,
        status: project.boardStatus === 'done' ? 'feita' : 'a_fazer',
        multiDay: startKey !== endKey
    };
}

function tripCheckExportItems(trip) {
    if (!trip?.id) return [];
    const tripTitle = trip.title?.trim() || 'Viagem';
    const payload = typeof trip.payload === 'object' && trip.payload ? trip.payload : {};
    const items = [];
    for (const c of payload.checks ?? []) {
        const title = c.title?.trim();
        if (!title) continue;
        const due = parseDueDate(c.dueOn ?? c.due_on);
        if (!due) continue;
        const done = Boolean(c.done ?? c.completed);
        items.push({
            sourceType: GoogleCalendarSourceType.TRIP_CHECK,
            sourceId: `${TRIP_CHECK_PREFIX}${trip.id}:${c.id}`,
            title: `${title} · ${tripTitle}`,
            description: typeof c.notes === 'string' ? c.notes : '',
            dueDate: due,
            dueTimeStart: null,
            dueTimeEnd: null,
            status: done ? 'feita' : 'a_fazer'
        });
    }
    return items;
}

function googleEventBody(item, timeZone) {
    const privateId = parseGoogleCalendarSourceId(item.sourceType, item.sourceId);
    const extended = {
        private: {
            [GOOGLE_CAL_PRIVATE_SOURCE]: item.sourceType,
            [GOOGLE_CAL_PRIVATE_SOURCE_ID]: privateId
        }
    };
    const isDone = item.status === 'feita';
    const summary = isDone ? `✓ ${item.title}` : item.title;

    if (item.multiDay && item.dueDateEnd) {
        return {
            summary,
            description: item.description || undefined,
            start: { date: item.dueDate },
            end: { date: addDaysKey(item.dueDateEnd, 1) },
            extendedProperties: extended,
            status: 'confirmed',
            transparency: isDone ? 'transparent' : 'opaque'
        };
    }

    const startTime = item.dueTimeStart;
    if (startTime) {
        const endTime = item.dueTimeEnd && item.dueTimeEnd > startTime ? item.dueTimeEnd : null;
        const end = endTime ?? addMinutesToTime(startTime, 60);
        return {
            summary,
            description: item.description || undefined,
            start: { dateTime: `${item.dueDate}T${startTime}:00`, timeZone },
            end: { dateTime: `${item.dueDate}T${end}:00`, timeZone },
            extendedProperties: extended,
            status: 'confirmed',
            transparency: isDone ? 'transparent' : 'opaque'
        };
    }

    return {
        summary,
        description: item.description || undefined,
        start: { date: item.dueDate },
        end: { date: addDaysKey(item.dueDate, 1) },
        extendedProperties: extended,
        status: 'confirmed',
        transparency: isDone ? 'transparent' : 'opaque'
    };
}

function addMinutesToTime(hhmm, minutes) {
    const [h, m] = hhmm.split(':').map(Number);
    const total = h * 60 + m + minutes;
    const nh = Math.floor(total / 60) % 24;
    const nm = total % 60;
    return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

async function upsertExportItem(calendar, defaultCalendarId, userId, item, timeZone, categoryId = null) {
    const targetCalendarId =
        (await resolveExportCalendarId(userId, categoryId)) || defaultCalendarId;
    const link = await getEventLink(userId, item.sourceType, item.sourceId);
    const requestBody = googleEventBody(item, timeZone);

    if (link?.google_event_id) {
        try {
            if (link.calendar_id !== targetCalendarId) {
                const { data: moved } = await calendar.events.move({
                    calendarId: link.calendar_id,
                    eventId: link.google_event_id,
                    destination: targetCalendarId
                });
                if (moved?.id) {
                    await calendar.events.patch({
                        calendarId: targetCalendarId,
                        eventId: moved.id,
                        requestBody
                    });
                    await upsertEventLink(userId, item.sourceType, item.sourceId, targetCalendarId, moved.id);
                    return;
                }
            }
            await calendar.events.patch({
                calendarId: link.calendar_id,
                eventId: link.google_event_id,
                requestBody
            });
            return;
        } catch (err) {
            if (err?.code !== 404) throw err;
        }
    }

    const { data } = await calendar.events.insert({
        calendarId: targetCalendarId,
        requestBody
    });
    if (!data.id) throw new Error('Evento Google sem id');
    await upsertEventLink(userId, item.sourceType, item.sourceId, targetCalendarId, data.id);
}

async function deleteExportItem(calendar, userId, sourceType, sourceId) {
    const link = await getEventLink(userId, sourceType, sourceId);
    if (!link) return;
    try {
        await calendar.events.delete({ calendarId: link.calendar_id, eventId: link.google_event_id });
    } catch (err) {
        if (err?.code !== 404) throw err;
    }
    await deleteEventLink(userId, sourceType, sourceId);
}

function syncWindow() {
    const now = new Date();
    const from = new Date(now);
    from.setMonth(from.getMonth() - 3);
    const to = new Date(now);
    to.setFullYear(to.getFullYear() + 1);
    return { from, to, fromIso: from.toISOString(), toIso: to.toISOString() };
}

function parseGoogleEvent(ev, calendarId, calendarSummary) {
    const start = ev.start?.dateTime ?? (ev.start?.date ? `${ev.start.date}T00:00:00` : null);
    const end = ev.end?.dateTime ?? (ev.end?.date ? `${ev.end.date}T23:59:59` : null);
    if (!start || !end || !ev.id) return null;
    const allDay = Boolean(ev.start?.date && !ev.start?.dateTime);
    const priv = ev.extendedProperties?.private ?? {};
    let linkedSourceType = priv[GOOGLE_CAL_PRIVATE_SOURCE] ?? null;
    let linkedSourceId = null;
    if (priv[GOOGLE_CAL_PRIVATE_SOURCE_ID]) {
        const split = splitGoogleCalendarSourceId(priv[GOOGLE_CAL_PRIVATE_SOURCE_ID]);
        if (split) {
            linkedSourceType = split.sourceType;
            linkedSourceId = split.sourceId;
        }
    }
    const agendaKind = classifyGoogleAgendaKind(ev, calendarSummary);
    const meetingLock = agendaKind === GOOGLE_AGENDA_KIND.MEETING_LOCK;
    return {
        calendarId,
        googleEventId: ev.id,
        calendarSummary,
        title: resolveGoogleAgendaTitle(ev, calendarSummary, agendaKind),
        startsAt: new Date(start).toISOString(),
        endsAt: new Date(end).toISOString(),
        allDay,
        linkedSourceType,
        linkedSourceId,
        meetingLock,
        agendaKind
    };
}

export async function listGoogleCalendarsForAgenda(userId) {
    const api = await calendarApiForUser(userId);
    if (!api) return [];
    const { calendar, conn } = api;
    const targetCalendarId = conn.target_calendar_id || null;
    const { data } = await withGoogleRetry(() => calendar.calendarList.list({ maxResults: 250 }));
    return (data.items ?? [])
        .filter((c) => c.id && c.id !== targetCalendarId)
        .map((c) => ({
            id: c.id,
            summary: c.summary ?? c.id,
            primary: Boolean(c.primary),
            backgroundColor: c.backgroundColor ?? null
        }))
        .sort((a, b) => {
            if (a.primary !== b.primary) return a.primary ? -1 : 1;
            return String(a.summary).localeCompare(String(b.summary), 'pt-BR');
        });
}

export async function runGoogleCalendarFullSync(userId) {
    const api = await calendarApiForUser(userId);
    if (!api) return { ok: false, error: 'not_connected' };

    const { calendar, conn, timeZone } = api;
    if (conn.export_by_category) {
        await ensureCategoryExportCalendars(userId);
    }
    const targetCalendarId = await ensureMeuMundoCalendar(userId);

    const calendarList = await calendar.calendarList.list({ maxResults: 250 });
    const granted = (calendarList.data.items ?? []).map((c) => c.id).filter(Boolean);
    await touchConnection(userId, { granted_calendar_ids: granted });

    const [tasks, trips, projects] = await Promise.all([
        fetchUserLifeTasks(userId),
        listTripsForUser(userId),
        fetchUserLifeProjects(userId)
    ]);

    const categories = await fetchUserLifeTaskCategories(userId);
    const slugCategoryId = (slug) => categories.find((c) => c.slug === slug)?.id ?? null;

    const exportItems = buildExportItems(tasks, trips, projects);
    let exported = 0;
    let exportFailed = 0;
    for (let i = 0; i < exportItems.length; i++) {
        const item = exportItems[i];
        let exportCategoryId = item.categoryId ?? null;
        if (item.sourceType === GoogleCalendarSourceType.LIFE_PROJECT) {
            exportCategoryId = slugCategoryId('mod_projetos');
        } else if (item.sourceType === GoogleCalendarSourceType.TRIP_CHECK) {
            exportCategoryId = slugCategoryId('mod_viagens');
        }
        try {
            await withGoogleRetry(() =>
                upsertExportItem(calendar, targetCalendarId, userId, item, timeZone, exportCategoryId)
            );
            exported++;
        } catch (err) {
            exportFailed++;
            console.warn(
                '[google-calendar] export failed',
                item.sourceType,
                item.sourceId,
                err?.message || err
            );
        }
        if (i > 0 && i % 6 === 0) await sleep(250);
    }

    const connRow = await getConnection(userId);
    const ownedExportIds = new Set([
        targetCalendarId,
        ...Object.values(connRow?.category_export_calendars ?? {})
    ]);

    const { from, to, fromIso, toIso } = syncWindow();
    const imported = [];

    for (const calId of granted) {
        if (!calId || ownedExportIds.has(calId)) continue;
        const calMeta = calendarList.data.items?.find((c) => c.id === calId);
        const summary = calMeta?.summary ?? calId;
        let pageToken;
        do {
            const { data } = await withGoogleRetry(() =>
                calendar.events.list({
                    calendarId: calId,
                    timeMin: from.toISOString(),
                    timeMax: to.toISOString(),
                    singleEvents: true,
                    orderBy: 'startTime',
                    pageToken,
                    maxResults: 2500
                })
            );
            for (const ev of data.items ?? []) {
                if (ev.status === 'cancelled') continue;
                const row = parseGoogleEvent(ev, calId, summary);
                if (row) imported.push(row);
            }
            pageToken = data.nextPageToken;
        } while (pageToken);
        await sleep(120);
    }

    await replaceImportedEvents(userId, imported);

    return {
        ok: true,
        exported,
        exportFailed,
        exportCandidates: exportItems.length,
        imported: imported.length,
        range: { from: fromIso, to: toIso }
    };
}

export async function syncLifeTaskToGoogle(userId, taskOrId) {
    try {
        const api = await calendarApiForUser(userId);
        if (!api) return;
        const { calendar, conn, timeZone } = api;
        if (conn.export_by_category) {
            await ensureCategoryExportCalendars(userId);
        }
        const calendarId = await ensureMeuMundoCalendar(userId);

        let task = taskOrId;
        if (typeof taskOrId === 'string') {
            const tasks = await fetchUserLifeTasks(userId);
            task = tasks.find((t) => t.id === taskOrId);
        }
        if (!task) return;

        const item = lifeTaskExportItem(task);
        if (!item) {
            await deleteExportItem(calendar, userId, GoogleCalendarSourceType.LIFE_TASK, task.id);
            return;
        }

        await withGoogleRetry(() =>
            upsertExportItem(calendar, calendarId, userId, item, timeZone, task.categoryId ?? null)
        );
    } catch (e) {
        console.error('[google-calendar] syncLifeTaskToGoogle', task?.id, e?.message || e);
    }
}

export async function deleteLifeTaskFromGoogle(userId, taskId) {
    try {
        const api = await calendarApiForUser(userId);
        if (!api) return;
        await deleteExportItem(
            api.calendar,
            userId,
            GoogleCalendarSourceType.LIFE_TASK,
            taskId
        );
    } catch (e) {
        console.warn('[google-calendar] deleteLifeTaskFromGoogle', e?.message || e);
    }
}

export async function syncLifeProjectToGoogle(userId, project) {
    try {
        const api = await calendarApiForUser(userId);
        if (!api) return;
        const { calendar, conn, timeZone } = api;
        const calendarId = conn.target_calendar_id || (await ensureMeuMundoCalendar(userId));
        const item = lifeProjectExportItem(project);
        if (!item) {
            await deleteExportItem(calendar, userId, GoogleCalendarSourceType.LIFE_PROJECT, project.id);
            return;
        }
        const categories = await fetchUserLifeTaskCategories(userId);
        const projetosId = categories.find((c) => c.slug === 'mod_projetos')?.id ?? null;
        await upsertExportItem(calendar, calendarId, userId, item, timeZone, projetosId);
    } catch (e) {
        console.warn('[google-calendar] syncLifeProjectToGoogle', e?.message || e);
    }
}

export async function deleteLifeProjectFromGoogle(userId, projectId) {
    try {
        const api = await calendarApiForUser(userId);
        if (!api) return;
        await deleteExportItem(api.calendar, userId, GoogleCalendarSourceType.LIFE_PROJECT, projectId);
    } catch (e) {
        console.warn('[google-calendar] deleteLifeProjectFromGoogle', e?.message || e);
    }
}

export async function syncTripChecksToGoogle(userId, tripOrId) {
    try {
        const api = await calendarApiForUser(userId);
        if (!api) return;
        const { calendar, conn, timeZone } = api;
        const calendarId = conn.target_calendar_id || (await ensureMeuMundoCalendar(userId));

        let trip = tripOrId;
        if (typeof tripOrId === 'string') {
            trip = await getTripForUser(userId, tripOrId);
        }
        if (!trip?.id) return;

        const exportItems = tripCheckExportItems(trip);
        const activeIds = new Set(exportItems.map((i) => i.sourceId));

        const categories = await fetchUserLifeTaskCategories(userId);
        const viagensId = categories.find((c) => c.slug === 'mod_viagens')?.id ?? null;
        for (const item of exportItems) {
            await upsertExportItem(calendar, calendarId, userId, item, timeZone, viagensId);
        }

        const prefix = `${TRIP_CHECK_PREFIX}${trip.id}:`;
        const linked = await listEventLinkSourceIdsWithPrefix(
            userId,
            GoogleCalendarSourceType.TRIP_CHECK,
            prefix
        );
        for (const sourceId of linked) {
            if (!activeIds.has(sourceId)) {
                await deleteExportItem(calendar, userId, GoogleCalendarSourceType.TRIP_CHECK, sourceId);
            }
        }
    } catch (e) {
        console.warn('[google-calendar] syncTripChecksToGoogle', e?.message || e);
    }
}

export async function deleteTripChecksFromGoogle(userId, tripId) {
    try {
        const api = await calendarApiForUser(userId);
        if (!api) return;
        const prefix = `${TRIP_CHECK_PREFIX}${tripId}:`;
        const linked = await listEventLinkSourceIdsWithPrefix(
            userId,
            GoogleCalendarSourceType.TRIP_CHECK,
            prefix
        );
        for (const sourceId of linked) {
            await deleteExportItem(api.calendar, userId, GoogleCalendarSourceType.TRIP_CHECK, sourceId);
        }
    } catch (e) {
        console.warn('[google-calendar] deleteTripChecksFromGoogle', e?.message || e);
    }
}

export { fetchImportedEventsForUser };