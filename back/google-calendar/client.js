import { google } from 'googleapis';
import { googleCalendarConfig, googleCalendarTimeZone } from './config.js';
import { getConnection, saveTokens, touchConnection } from './store.js';

export function createOAuth2Client() {
    const cfg = googleCalendarConfig();
    return new google.auth.OAuth2(cfg.clientId, cfg.clientSecret, cfg.redirectUri);
}

export function authUrl(state) {
    const client = createOAuth2Client();
    const cfg = googleCalendarConfig();
    return client.generateAuthUrl({
        access_type: 'offline',
        prompt: 'consent',
        scope: cfg.scopes,
        state
    });
}

export async function calendarApiForUser(userId) {
    const conn = await getConnection(userId);
    if (!conn?.refresh_token) return null;

    const client = createOAuth2Client();
    client.setCredentials({
        refresh_token: conn.refresh_token,
        access_token: conn.access_token ?? undefined,
        expiry_date: conn.token_expiry ? new Date(conn.token_expiry).getTime() : undefined
    });

    client.on('tokens', async (tokens) => {
        if (!tokens.access_token) return;
        await saveTokens(userId, {
            access_token: tokens.access_token,
            token_expiry: tokens.expiry_date ? new Date(tokens.expiry_date).toISOString() : null
        });
    });

    const calendar = google.calendar({ version: 'v3', auth: client });
    return { calendar, conn, timeZone: googleCalendarTimeZone() };
}

export async function ensureMeuMundoCalendar(userId) {
    const api = await calendarApiForUser(userId);
    if (!api) throw new Error('Google Calendar não conectado');

    const { calendar, conn } = api;
    if (conn.target_calendar_id) {
        try {
            await calendar.calendars.get({ calendarId: conn.target_calendar_id });
            await ensureCalendarListEntry(calendar, conn.target_calendar_id);
            return conn.target_calendar_id;
        } catch {
            /* recria */
        }
    }

    const { data } = await calendar.calendars.insert({
        requestBody: {
            summary: 'Meu Mundo',
            description: 'Tarefas e compromissos sincronizados pelo Meu Mundo',
            timeZone: googleCalendarTimeZone()
        }
    });
    const id = data.id;
    if (!id) throw new Error('Não foi possível criar o calendário Meu Mundo');
    await ensureCalendarListEntry(calendar, id);
    await touchConnection(userId, { target_calendar_id: id });
    return id;
}

/** Calendários criados pela API não entram na lista do app Google até `calendarList.insert`. */
export async function ensureCalendarListEntry(calendar, calendarId) {
    try {
        await calendar.calendarList.get({ calendarId });
        await calendar.calendarList.patch({
            calendarId,
            requestBody: { selected: true, hidden: false }
        });
    } catch (err) {
        if (err?.code !== 404) throw err;
        await calendar.calendarList.insert({
            id: calendarId,
            requestBody: { selected: true, hidden: false }
        });
    }
}