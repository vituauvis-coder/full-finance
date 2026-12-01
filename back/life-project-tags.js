import crypto from 'node:crypto';
import { query } from './db.js';
import { ensureTasksSchema } from './migrations/ensure-tasks-schema.js';

function normalizeTagLabel(raw) {
    const t = String(raw ?? '').trim().replace(/\s+/g, ' ');
    if (!t) return '';
    return t.slice(0, 48);
}

export async function fetchUserLifeProjectTags(userId) {
    await ensureTasksSchema();
    const { rows } = await query(
        `SELECT label
         FROM life_project_tag_catalog
         WHERE user_id = $1
         ORDER BY LOWER(label) ASC`,
        [userId]
    );
    return rows.map((r) => r.label).filter(Boolean);
}

export async function upsertUserLifeProjectTags(userId, tags) {
    await ensureTasksSchema();
    const labels = [
        ...new Set(
            (Array.isArray(tags) ? tags : [])
                .map(normalizeTagLabel)
                .filter(Boolean)
        )
    ];
    if (!labels.length) return;
    for (const label of labels) {
        await query(
            `INSERT INTO life_project_tag_catalog (id, user_id, label)
             VALUES ($1, $2, $3)
             ON CONFLICT (user_id, label) DO NOTHING`,
            [crypto.randomUUID(), userId, label]
        );
    }
}

export function registerLifeProjectTagRoutes(app, requireAuth) {
    app.get('/api/life-project-tags', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            res.json({ tags: await fetchUserLifeProjectTags(uid) });
        } catch (e) {
            console.error('GET /api/life-project-tags', e);
            res.status(500).json({ error: e.message || 'Erro ao listar tags' });
        }
    });

    app.post('/api/life-project-tags', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const label = normalizeTagLabel(req.body?.label);
            if (!label) return res.status(400).json({ error: 'Tag inválida' });
            await upsertUserLifeProjectTags(uid, [label]);
            res.json({ tags: await fetchUserLifeProjectTags(uid) });
        } catch (e) {
            console.error('POST /api/life-project-tags', e);
            res.status(500).json({ error: e.message || 'Erro ao salvar tag' });
        }
    });
}