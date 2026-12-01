import crypto from 'node:crypto';
import { query } from '../db.js';
import { googleCalendarConfig } from './config.js';
import { authUrl, createOAuth2Client } from './client.js';
import { deleteConnection, getConnection, upsertConnection } from './store.js';
import { ensureGoogleCalendarSchema } from '../migrations/google-calendar-schema.js';
import {
    fetchImportedEventsForUser,
    listGoogleCalendarsForAgenda,
    runGoogleCalendarFullSync
} from './sync.js';
import {
    fetchEventAgendaPrefs,
    fetchEventAreaOverrides,
    upsertEventAgendaPrefs,
    fetchEventKindOverrides,
    getCalendarAreaMap,
    getCalendarKindMap,
    getCategoryExportCalendars,
    saveCalendarAreaMap,
    saveCalendarKindMap,
    setExportByCategory,
    upsertEventAreaOverride,
    upsertEventKindOverride
} from './store.js';
import { ensureCategoryExportCalendars } from './export-calendars.js';

function syncWindow() {
    const now = new Date();
    const from = new Date(now);
    from.setMonth(from.getMonth() - 3);
    const to = new Date(now);
    to.setFullYear(to.getFullYear() + 1);
    return { fromIso: from.toISOString(), toIso: to.toISOString() };
}

export function registerGoogleCalendarRoutes(app, requireAuth) {
    app.get('/api/integrations/google-calendar/status', requireAuth, async (req, res) => {
        try {
            await ensureGoogleCalendarSchema();
            const cfg = googleCalendarConfig();
            const conn = await getConnection(req.session.userId);
            res.json({
                configured: cfg.configured,
                connected: Boolean(conn?.refresh_token),
                targetCalendarId: conn?.target_calendar_id ?? null,
                connectedAt: conn?.connected_at ?? null,
                exportByCategory: Boolean(conn?.export_by_category),
                categoryExportCalendars: conn?.category_export_calendars ?? {}
            });
        } catch (e) {
            console.error('GET google-calendar/status', e);
            res.status(500).json({ error: e.message || 'Erro' });
        }
    });

    app.get('/api/integrations/google-calendar/auth', requireAuth, async (req, res) => {
        const cfg = googleCalendarConfig();
        if (!cfg.configured) {
            return res.status(503).json({
                error: 'Google Calendar não configurado. Defina GOOGLE_CALENDAR_CLIENT_ID e GOOGLE_CALENDAR_CLIENT_SECRET no .env.'
            });
        }
        const state = crypto.randomBytes(18).toString('hex');
        req.session.googleCalendarOAuthState = state;
        res.json({ url: authUrl(state) });
    });

    app.get('/api/integrations/google-calendar/callback', async (req, res) => {
        const cfg = googleCalendarConfig();
        const fail = (msg) => res.redirect(`${cfg.publicAppUrl}/tarefas?googleCalendar=error&message=${encodeURIComponent(msg)}`);

        try {
            const { code, state } = req.query;
            if (!code || typeof code !== 'string') return fail('Código OAuth ausente');
            if (!req.session?.userId) return fail('Faça login no Meu Mundo antes de conectar o Google');
            if (!state || state !== req.session.googleCalendarOAuthState) return fail('State OAuth inválido');
            delete req.session.googleCalendarOAuthState;

            const client = createOAuth2Client();
            const { tokens } = await client.getToken(code);
            await upsertConnection(req.session.userId, tokens);

            await runGoogleCalendarFullSync(req.session.userId);
            res.redirect(`${cfg.publicAppUrl}/tarefas?googleCalendar=connected`);
        } catch (e) {
            console.error('google-calendar callback', e);
            fail(e.message || 'Falha ao conectar');
        }
    });

    app.post('/api/integrations/google-calendar/disconnect', requireAuth, async (req, res) => {
        try {
            await deleteConnection(req.session.userId);
            res.json({ ok: true });
        } catch (e) {
            console.error('POST google-calendar/disconnect', e);
            res.status(500).json({ error: e.message || 'Erro' });
        }
    });

    app.post('/api/integrations/google-calendar/sync', requireAuth, async (req, res) => {
        try {
            const result = await runGoogleCalendarFullSync(req.session.userId);
            if (!result.ok) return res.status(400).json({ error: 'Google Calendar não conectado' });
            res.json(result);
        } catch (e) {
            console.error('POST google-calendar/sync', e);
            res.status(500).json({ error: e.message || 'Erro ao sincronizar' });
        }
    });

    app.get('/api/integrations/google-calendar/events', requireAuth, async (req, res) => {
        try {
            const conn = await getConnection(req.session.userId);
            if (!conn) return res.json({ events: [] });
            const { fromIso, toIso } = syncWindow();
            const [events, prefs, eventKindOverrides, calendarKindMap] = await Promise.all([
                fetchImportedEventsForUser(req.session.userId, fromIso, toIso),
                fetchEventAgendaPrefs(req.session.userId),
                fetchEventKindOverrides(req.session.userId),
                getCalendarKindMap(req.session.userId)
            ]);
            res.json({
                events,
                ...prefs,
                eventKindOverrides,
                calendarKindMap,
                range: { from: fromIso, to: toIso }
            });
        } catch (e) {
            console.error('GET google-calendar/events', e);
            res.status(500).json({ error: e.message || 'Erro' });
        }
    });

    app.get('/api/integrations/google-calendar/calendars', requireAuth, async (req, res) => {
        try {
            const conn = await getConnection(req.session.userId);
            if (!conn?.refresh_token) return res.json({ calendars: [], mappings: {} });
            const [calendars, mappings, calendarKinds] = await Promise.all([
                listGoogleCalendarsForAgenda(req.session.userId),
                getCalendarAreaMap(req.session.userId),
                getCalendarKindMap(req.session.userId)
            ]);
            res.json({ calendars, mappings, calendarKinds });
        } catch (e) {
            console.error('GET google-calendar/calendars', e);
            res.status(500).json({ error: e.message || 'Erro' });
        }
    });

    app.put('/api/integrations/google-calendar/event-area', requireAuth, async (req, res) => {
        try {
            const conn = await getConnection(req.session.userId);
            if (!conn?.refresh_token) return res.status(400).json({ error: 'Google Calendar não conectado' });
            const { calendarId, googleEventId, categoryId, priority } = req.body ?? {};
            if (!calendarId || !googleEventId) {
                return res.status(400).json({ error: 'calendarId e googleEventId são obrigatórios' });
            }
            let resolvedCategoryId = categoryId ? String(categoryId) : null;
            if (resolvedCategoryId) {
                let { rows } = await query(
                    `SELECT id FROM life_task_categories WHERE user_id = $1 AND id = $2`,
                    [req.session.userId, resolvedCategoryId]
                );
                if (!rows.length && resolvedCategoryId.startsWith('__fixed__')) {
                    const slug = resolvedCategoryId.slice('__fixed__'.length);
                    ({ rows } = await query(
                        `SELECT id FROM life_task_categories WHERE user_id = $1 AND slug = $2`,
                        [req.session.userId, slug]
                    ));
                    resolvedCategoryId = rows[0]?.id ?? null;
                } else if (!rows.length) {
                    return res.status(400).json({ error: 'Área inválida' });
                }
            }
            const allowedPri = new Set(['nenhuma', 'baixa', 'media', 'alta', null, undefined, '']);
            if (priority != null && priority !== '' && !allowedPri.has(priority)) {
                return res.status(400).json({ error: 'Prioridade inválida' });
            }
            await upsertEventAgendaPrefs(req.session.userId, String(calendarId), String(googleEventId), {
                categoryId: categoryId !== undefined ? resolvedCategoryId : undefined,
                priority: priority !== undefined ? (priority || 'nenhuma') : undefined
            });
            const prefs = await fetchEventAgendaPrefs(req.session.userId);
            res.json({ ok: true, ...prefs });
        } catch (e) {
            console.error('PUT google-calendar/event-area', e);
            res.status(500).json({ error: e.message || 'Erro ao salvar' });
        }
    });

    app.put('/api/integrations/google-calendar/event-kind', requireAuth, async (req, res) => {
        try {
            const conn = await getConnection(req.session.userId);
            if (!conn?.refresh_token) return res.status(400).json({ error: 'Google Calendar não conectado' });
            const { calendarId, googleEventId, agendaKind } = req.body ?? {};
            if (!calendarId || !googleEventId) {
                return res.status(400).json({ error: 'calendarId e googleEventId são obrigatórios' });
            }
            await upsertEventKindOverride(
                req.session.userId,
                String(calendarId),
                String(googleEventId),
                agendaKind ? String(agendaKind) : null
            );
            const eventKindOverrides = await fetchEventKindOverrides(req.session.userId);
            res.json({ ok: true, eventKindOverrides });
        } catch (e) {
            console.error('PUT google-calendar/event-kind', e);
            res.status(500).json({ error: e.message || 'Erro ao salvar' });
        }
    });

    app.put('/api/integrations/google-calendar/calendar-kinds', requireAuth, async (req, res) => {
        try {
            const conn = await getConnection(req.session.userId);
            if (!conn?.refresh_token) return res.status(400).json({ error: 'Google Calendar não conectado' });
            const incoming = req.body?.mappings;
            if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
                return res.status(400).json({ error: 'Envie { mappings: { calendarId: agendaKind } }' });
            }
            const prev = await getCalendarKindMap(req.session.userId);
            const next = { ...prev };
            const allowed = new Set(['meeting_lock', 'google_event', 'google_task', '']);
            for (const [calId, kind] of Object.entries(incoming)) {
                if (!calId || typeof calId !== 'string') continue;
                if (!kind || kind === 'auto') delete next[calId];
                else if (allowed.has(kind)) next[calId] = String(kind);
            }
            const calendarKinds = await saveCalendarKindMap(req.session.userId, next);
            res.json({ ok: true, calendarKinds });
        } catch (e) {
            console.error('PUT google-calendar/calendar-kinds', e);
            res.status(500).json({ error: e.message || 'Erro ao salvar' });
        }
    });

    app.put('/api/integrations/google-calendar/export-by-category', requireAuth, async (req, res) => {
        try {
            const conn = await getConnection(req.session.userId);
            if (!conn?.refresh_token) return res.status(400).json({ error: 'Google Calendar não conectado' });
            const enabled = Boolean(req.body?.enabled);
            await setExportByCategory(req.session.userId, enabled);
            res.json({ ok: true, exportByCategory: enabled });
        } catch (e) {
            console.error('PUT google-calendar/export-by-category', e);
            res.status(500).json({ error: e.message || 'Erro' });
        }
    });

    app.post('/api/integrations/google-calendar/ensure-export-calendars', requireAuth, async (req, res) => {
        try {
            const result = await ensureCategoryExportCalendars(req.session.userId);
            if (!result.ok) return res.status(400).json({ error: result.error || 'Não conectado' });
            const calendars = await getCategoryExportCalendars(req.session.userId);
            res.json({ ok: true, categoryExportCalendars: calendars });
        } catch (e) {
            console.error('POST google-calendar/ensure-export-calendars', e);
            res.status(500).json({ error: e.message || 'Erro ao criar calendários' });
        }
    });

    app.put('/api/integrations/google-calendar/calendar-areas', requireAuth, async (req, res) => {
        try {
            const conn = await getConnection(req.session.userId);
            if (!conn?.refresh_token) return res.status(400).json({ error: 'Google Calendar não conectado' });
            const incoming = req.body?.mappings;
            if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
                return res.status(400).json({ error: 'Envie { mappings: { calendarId: categoryId } }' });
            }
            const prev = await getCalendarAreaMap(req.session.userId);
            const next = { ...prev };
            for (const [calId, catId] of Object.entries(incoming)) {
                if (!calId || typeof calId !== 'string') continue;
                if (catId == null || catId === '') delete next[calId];
                else next[calId] = String(catId);
            }
            const mappings = await saveCalendarAreaMap(req.session.userId, next);
            res.json({ ok: true, mappings });
        } catch (e) {
            console.error('PUT google-calendar/calendar-areas', e);
            res.status(500).json({ error: e.message || 'Erro ao salvar' });
        }
    });
}