import {
    GOOGLE_CAL_APP_CALENDAR_SUMMARY,
    GOOGLE_CAL_AREA_CALENDAR_PREFIX
} from '../../motor/tarefas/google-calendar-keys.js';
import { hexToGoogleCalendarColor } from '../../motor/tarefas/google-calendar-colors.js';
import { fetchUserLifeTaskCategories } from '../life-task-categories.js';
import { calendarApiForUser, ensureCalendarListEntry } from './client.js';
import { getCategoryExportCalendars, getConnection, saveCategoryExportCalendars } from './store.js';
import { googleCalendarTimeZone } from './config.js';

export async function resolveExportCalendarId(userId, categoryId) {
    const conn = await getConnection(userId);
    if (!conn?.refresh_token) return null;
    if (!conn.export_by_category) {
        return conn.target_calendar_id || null;
    }
    const map = conn.category_export_calendars ?? {};
    if (categoryId && map[categoryId]) return map[categoryId];
    return conn.target_calendar_id || null;
}

export async function ensureCategoryExportCalendars(userId) {
    const api = await calendarApiForUser(userId);
    if (!api) return { ok: false, error: 'not_connected' };

    const categories = await fetchUserLifeTaskCategories(userId);
    const existing = await getCategoryExportCalendars(userId);
    const map = { ...existing };
    const { calendar } = api;
    const tz = googleCalendarTimeZone();

    for (const cat of categories) {
        const summary = `${GOOGLE_CAL_AREA_CALENDAR_PREFIX}${cat.label}`;
        const bg = hexToGoogleCalendarColor(cat.color);
        let calId = map[cat.id];

        if (calId) {
            try {
                await calendar.calendars.get({ calendarId: calId });
                await calendar.calendars.patch({
                    calendarId: calId,
                    requestBody: { summary, backgroundColor: bg }
                });
                continue;
            } catch {
                delete map[cat.id];
            }
        }

        const { data } = await calendar.calendars.insert({
            requestBody: {
                summary,
                description: `Área «${cat.label}» (${GOOGLE_CAL_APP_CALENDAR_SUMMARY})`,
                timeZone: tz,
                backgroundColor: bg
            }
        });
        if (data.id) {
            map[cat.id] = data.id;
            await ensureCalendarListEntry(calendar, data.id);
        }
    }

    for (const calId of Object.values(map)) {
        if (calId) await ensureCalendarListEntry(calendar, calId);
    }

    await saveCategoryExportCalendars(userId, map);
    return { ok: true, calendars: map };
}