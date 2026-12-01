import { query } from '../db.js';
import { ensureGoogleCalendarSchema } from '../migrations/google-calendar-schema.js';

export async function getConnection(userId) {
    await ensureGoogleCalendarSchema();
    const { rows } = await query(
        `SELECT user_id, refresh_token, access_token, token_expiry, target_calendar_id, granted_calendar_ids,
                calendar_area_map, calendar_kind_map, export_by_category, category_export_calendars,
                connected_at, updated_at
         FROM user_google_calendar WHERE user_id = $1`,
        [userId]
    );
    return rows[0] ?? null;
}

export async function upsertConnection(userId, tokens) {
    await ensureGoogleCalendarSchema();
    if (!tokens.refresh_token) {
        const existing = await getConnection(userId);
        if (!existing?.refresh_token) throw new Error('Google não devolveu refresh_token — tente conectar de novo.');
        tokens.refresh_token = existing.refresh_token;
    }
    await query(
        `INSERT INTO user_google_calendar (user_id, refresh_token, access_token, token_expiry, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (user_id) DO UPDATE SET
            refresh_token = EXCLUDED.refresh_token,
            access_token = EXCLUDED.access_token,
            token_expiry = EXCLUDED.token_expiry,
            updated_at = NOW()`,
        [
            userId,
            tokens.refresh_token,
            tokens.access_token ?? null,
            tokens.expiry_date ? new Date(tokens.expiry_date).toISOString() : null
        ]
    );
}

export async function saveTokens(userId, patch) {
    await ensureGoogleCalendarSchema();
    await query(
        `UPDATE user_google_calendar
         SET access_token = COALESCE($2, access_token),
             token_expiry = COALESCE($3::timestamptz, token_expiry),
             updated_at = NOW()
         WHERE user_id = $1`,
        [userId, patch.access_token ?? null, patch.token_expiry ?? null]
    );
}

export async function touchConnection(userId, patch) {
    await ensureGoogleCalendarSchema();
    const sets = [];
    const vals = [userId];
    let i = 2;
    if (patch.target_calendar_id !== undefined) {
        sets.push(`target_calendar_id = $${i++}`);
        vals.push(patch.target_calendar_id);
    }
    if (patch.granted_calendar_ids !== undefined) {
        sets.push(`granted_calendar_ids = $${i++}::jsonb`);
        vals.push(JSON.stringify(patch.granted_calendar_ids));
    }
    if (!sets.length) return;
    sets.push('updated_at = NOW()');
    await query(`UPDATE user_google_calendar SET ${sets.join(', ')} WHERE user_id = $1`, vals);
}

export async function getCategoryExportCalendars(userId) {
    const conn = await getConnection(userId);
    const raw = conn?.category_export_calendars;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return raw;
}

export async function saveCategoryExportCalendars(userId, map) {
    await ensureGoogleCalendarSchema();
    await query(
        `UPDATE user_google_calendar SET category_export_calendars = $2::jsonb, updated_at = NOW() WHERE user_id = $1`,
        [userId, JSON.stringify(map ?? {})]
    );
}

export async function setExportByCategory(userId, enabled) {
    await ensureGoogleCalendarSchema();
    await query(`UPDATE user_google_calendar SET export_by_category = $2, updated_at = NOW() WHERE user_id = $1`, [
        userId,
        Boolean(enabled)
    ]);
}

export async function getCalendarKindMap(userId) {
    const conn = await getConnection(userId);
    const raw = conn?.calendar_kind_map;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return raw;
}

export async function saveCalendarKindMap(userId, map) {
    await ensureGoogleCalendarSchema();
    const safe = {};
    const allowed = new Set(['meeting_lock', 'google_event', 'google_task']);
    for (const [calId, kind] of Object.entries(map ?? {})) {
        if (!calId || !allowed.has(kind)) continue;
        safe[calId] = kind;
    }
    await query(
        `UPDATE user_google_calendar SET calendar_kind_map = $2::jsonb, updated_at = NOW() WHERE user_id = $1`,
        [userId, JSON.stringify(safe)]
    );
    return safe;
}

export async function fetchEventKindOverrides(userId) {
    await ensureGoogleCalendarSchema();
    const { rows } = await query(
        `SELECT calendar_id, google_event_id, agenda_kind
         FROM google_calendar_event_kind_overrides WHERE user_id = $1`,
        [userId]
    );
    const map = {};
    for (const r of rows) {
        map[googleEventAreaOverrideKey(r.calendar_id, r.google_event_id)] = r.agenda_kind;
    }
    return map;
}

export async function upsertEventKindOverride(userId, calendarId, googleEventId, agendaKind) {
    await ensureGoogleCalendarSchema();
    const allowed = new Set(['meeting_lock', 'google_event', 'google_task']);
    if (!agendaKind || !allowed.has(agendaKind)) {
        await query(
            `DELETE FROM google_calendar_event_kind_overrides
             WHERE user_id = $1 AND calendar_id = $2 AND google_event_id = $3`,
            [userId, calendarId, googleEventId]
        );
        return;
    }
    await query(
        `INSERT INTO google_calendar_event_kind_overrides (
            user_id, calendar_id, google_event_id, agenda_kind, updated_at
        ) VALUES ($1, $2, $3, $4, NOW())
        ON CONFLICT (user_id, calendar_id, google_event_id) DO UPDATE SET
            agenda_kind = EXCLUDED.agenda_kind,
            updated_at = NOW()`,
        [userId, calendarId, googleEventId, agendaKind]
    );
}

export async function deleteConnection(userId) {
    await ensureGoogleCalendarSchema();
    await query(`DELETE FROM google_calendar_event_kind_overrides WHERE user_id = $1`, [userId]);
    await query(`DELETE FROM google_calendar_event_area_overrides WHERE user_id = $1`, [userId]);
    await query(`DELETE FROM google_calendar_event_links WHERE user_id = $1`, [userId]);
    await query(`DELETE FROM google_calendar_imported_events WHERE user_id = $1`, [userId]);
    await query(`DELETE FROM user_google_calendar WHERE user_id = $1`, [userId]);
}

export async function upsertEventLink(userId, sourceType, sourceId, calendarId, googleEventId) {
    await ensureGoogleCalendarSchema();
    await query(
        `INSERT INTO google_calendar_event_links (user_id, source_type, source_id, calendar_id, google_event_id, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (user_id, source_type, source_id) DO UPDATE SET
            calendar_id = EXCLUDED.calendar_id,
            google_event_id = EXCLUDED.google_event_id,
            updated_at = NOW()`,
        [userId, sourceType, sourceId, calendarId, googleEventId]
    );
}

export async function getEventLink(userId, sourceType, sourceId) {
    const { rows } = await query(
        `SELECT calendar_id, google_event_id FROM google_calendar_event_links
         WHERE user_id = $1 AND source_type = $2 AND source_id = $3`,
        [userId, sourceType, sourceId]
    );
    return rows[0] ?? null;
}

export async function deleteEventLink(userId, sourceType, sourceId) {
    await query(`DELETE FROM google_calendar_event_links WHERE user_id = $1 AND source_type = $2 AND source_id = $3`, [
        userId,
        sourceType,
        sourceId
    ]);
}

/** `prefix` sem `%` — ex. `trip-check:uuid:` */
export async function listEventLinkSourceIdsWithPrefix(userId, sourceType, prefix) {
    await ensureGoogleCalendarSchema();
    const { rows } = await query(
        `SELECT source_id FROM google_calendar_event_links
         WHERE user_id = $1 AND source_type = $2 AND source_id LIKE $3`,
        [userId, sourceType, `${prefix}%`]
    );
    return rows.map((r) => r.source_id);
}

export async function replaceImportedEvents(userId, events) {
    await ensureGoogleCalendarSchema();
    await query(`DELETE FROM google_calendar_imported_events WHERE user_id = $1`, [userId]);
    for (const ev of events) {
        await query(
            `INSERT INTO google_calendar_imported_events (
                user_id, calendar_id, google_event_id, calendar_summary, title,
                starts_at, ends_at, all_day, linked_source_type, linked_source_id, meeting_lock, agenda_kind, updated_at
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW())`,
            [
                userId,
                ev.calendarId,
                ev.googleEventId,
                ev.calendarSummary ?? null,
                ev.title,
                ev.startsAt,
                ev.endsAt,
                ev.allDay,
                ev.linkedSourceType ?? null,
                ev.linkedSourceId ?? null,
                Boolean(ev.meetingLock),
                ev.agendaKind ?? 'google_event'
            ]
        );
    }
}

export async function getCalendarAreaMap(userId) {
    const conn = await getConnection(userId);
    const raw = conn?.calendar_area_map;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return raw;
}

export function googleEventAreaOverrideKey(calendarId, googleEventId) {
    return `${calendarId}::${googleEventId}`;
}

export async function fetchEventAgendaPrefs(userId) {
    await ensureGoogleCalendarSchema();
    const { rows } = await query(
        `SELECT calendar_id, google_event_id, category_id, priority
         FROM google_calendar_event_area_overrides WHERE user_id = $1`,
        [userId]
    );
    const eventCategoryOverrides = {};
    const eventPriorityOverrides = {};
    for (const r of rows) {
        const key = googleEventAreaOverrideKey(r.calendar_id, r.google_event_id);
        if (r.category_id) eventCategoryOverrides[key] = r.category_id;
        if (r.priority) eventPriorityOverrides[key] = r.priority;
    }
    return { eventCategoryOverrides, eventPriorityOverrides };
}

/** @deprecated use fetchEventAgendaPrefs */
export async function fetchEventAreaOverrides(userId) {
    const { eventCategoryOverrides } = await fetchEventAgendaPrefs(userId);
    return eventCategoryOverrides;
}

export async function upsertEventAgendaPrefs(userId, calendarId, googleEventId, prefs) {
    await ensureGoogleCalendarSchema();
    const { rows: existing } = await query(
        `SELECT category_id, priority FROM google_calendar_event_area_overrides
         WHERE user_id = $1 AND calendar_id = $2 AND google_event_id = $3`,
        [userId, calendarId, googleEventId]
    );
    const prev = existing[0];
    const categoryId = prefs.categoryId !== undefined ? prefs.categoryId : (prev?.category_id ?? null);
    const priority = prefs.priority !== undefined ? prefs.priority : (prev?.priority ?? null);
    const cleanPriority = priority && priority !== 'nenhuma' ? priority : null;

    if (!categoryId && !cleanPriority) {
        await query(
            `DELETE FROM google_calendar_event_area_overrides
             WHERE user_id = $1 AND calendar_id = $2 AND google_event_id = $3`,
            [userId, calendarId, googleEventId]
        );
        return;
    }

    await query(
        `INSERT INTO google_calendar_event_area_overrides (
            user_id, calendar_id, google_event_id, category_id, priority, updated_at
        ) VALUES ($1, $2, $3, $4, $5, NOW())
        ON CONFLICT (user_id, calendar_id, google_event_id) DO UPDATE SET
            category_id = EXCLUDED.category_id,
            priority = EXCLUDED.priority,
            updated_at = NOW()`,
        [userId, calendarId, googleEventId, categoryId, cleanPriority]
    );
}

export async function upsertEventAreaOverride(userId, calendarId, googleEventId, categoryId) {
    await upsertEventAgendaPrefs(userId, calendarId, googleEventId, { categoryId });
}

export async function saveCalendarAreaMap(userId, map) {
    await ensureGoogleCalendarSchema();
    const safe = {};
    for (const [calId, catId] of Object.entries(map ?? {})) {
        if (!calId || typeof calId !== 'string') continue;
        if (catId == null || catId === '') continue;
        safe[calId] = String(catId);
    }
    await query(
        `UPDATE user_google_calendar SET calendar_area_map = $2::jsonb, updated_at = NOW() WHERE user_id = $1`,
        [userId, JSON.stringify(safe)]
    );
    return safe;
}

export async function fetchImportedEventsForUser(userId, fromIso, toIso) {
    await ensureGoogleCalendarSchema();
    const { rows } = await query(
        `SELECT calendar_id AS "calendarId",
                google_event_id AS "googleEventId",
                calendar_summary AS "calendarSummary",
                title,
                starts_at AS "startsAt",
                ends_at AS "endsAt",
                all_day AS "allDay",
                linked_source_type AS "linkedSourceType",
                linked_source_id AS "linkedSourceId",
                meeting_lock AS "meetingLock",
                agenda_kind AS "agendaKind"
         FROM google_calendar_imported_events
         WHERE user_id = $1 AND starts_at < $3::timestamptz AND ends_at > $2::timestamptz
         ORDER BY starts_at ASC, title ASC`,
        [userId, fromIso, toIso]
    );
    return rows;
}