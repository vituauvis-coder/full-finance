import crypto from 'node:crypto';
import { query } from './db.js';
import { ensureTasksSchema } from './migrations/ensure-tasks-schema.js';
import { DEFAULT_TASK_CATEGORIES } from '../motor/tarefas/default-categories.js';
import { FIXED_TASK_CATEGORIES, isFixedTaskCategorySlug } from '../motor/tarefas/fixed-categories.js';
import { normalizeCategoryColor, slugifyCategoryLabel } from '../motor/tarefas/category-color.js';

const CAT_SELECT = `
    SELECT
        id,
        user_id AS "userId",
        slug,
        label,
        color,
        sort_order AS "sortOrder",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
    FROM life_task_categories`;

export async function ensureUserTaskCategories(userId) {
    await ensureTasksSchema();
    await ensureFixedTaskCategories(userId);
    const { rows: existing } = await query(`SELECT id FROM life_task_categories WHERE user_id = $1 LIMIT 1`, [userId]);
    if (existing.length) return;

    for (const def of [...FIXED_TASK_CATEGORIES, ...DEFAULT_TASK_CATEGORIES]) {
        const id = crypto.randomUUID();
        await query(
            `INSERT INTO life_task_categories (id, user_id, slug, label, color, sort_order)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (user_id, slug) DO NOTHING`,
            [id, userId, def.slug, def.label, def.color, def.sortOrder]
        );
    }

    await query(
        `UPDATE life_tasks t
         SET category_id = c.id
         FROM life_task_categories c
         WHERE t.user_id = $1
           AND c.user_id = $1
           AND t.category_id IS NULL
           AND c.slug = t.life_category`,
        [userId]
    );

    await query(
        `UPDATE life_tasks t
         SET category_id = c.id
         FROM life_task_categories c
         WHERE t.user_id = $1
           AND c.user_id = $1
           AND t.category_id IS NULL
           AND c.slug = 'pessoal'`,
        [userId]
    );
}

export async function ensureFixedTaskCategories(userId) {
    await ensureTasksSchema();
    for (const def of FIXED_TASK_CATEGORIES) {
        const id = crypto.randomUUID();
        await query(
            `INSERT INTO life_task_categories (id, user_id, slug, label, color, sort_order)
             VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (user_id, slug) DO UPDATE SET
                label = EXCLUDED.label,
                updated_at = NOW()`,
            [id, userId, def.slug, def.label, def.color, def.sortOrder]
        );
    }
}

export async function fetchUserLifeTaskCategories(userId) {
    await ensureUserTaskCategories(userId);
    await ensureFixedTaskCategories(userId);
    const { rows } = await query(`${CAT_SELECT} WHERE user_id = $1 ORDER BY sort_order ASC, LOWER(label) ASC`, [userId]);
    return rows.map((r) => ({
        ...r,
        color: normalizeCategoryColor(r.color)
    }));
}

async function uniqueSlugForUser(userId, baseSlug, excludeId = null) {
    let slug = baseSlug;
    let n = 0;
    for (;;) {
        const { rows } = await query(
            `SELECT id FROM life_task_categories WHERE user_id = $1 AND slug = $2${excludeId ? ' AND id <> $3' : ''} LIMIT 1`,
            excludeId ? [userId, slug, excludeId] : [userId, slug]
        );
        if (!rows[0]) return slug;
        n += 1;
        slug = `${baseSlug.slice(0, 32)}_${n}`;
    }
}

async function categoryOwnedByUser(userId, categoryId) {
    const { rows } = await query(`SELECT id, slug FROM life_task_categories WHERE id = $1 AND user_id = $2`, [
        categoryId,
        userId
    ]);
    return rows[0] || null;
}

export async function resolveTaskCategoryId(userId, { categoryId, lifeCategory }) {
    await ensureUserTaskCategories(userId);
    if (categoryId) {
        const row = await categoryOwnedByUser(userId, categoryId);
        if (row) return { categoryId: row.id, lifeCategory: row.slug };
    }
    if (lifeCategory) {
        const slug = String(lifeCategory).trim();
        const { rows } = await query(`SELECT id, slug FROM life_task_categories WHERE user_id = $1 AND slug = $2`, [
            userId,
            slug
        ]);
        if (rows[0]) return { categoryId: rows[0].id, lifeCategory: rows[0].slug };
    }
    const { rows: fallback } = await query(
        `SELECT id, slug FROM life_task_categories WHERE user_id = $1 ORDER BY sort_order ASC LIMIT 1`,
        [userId]
    );
    const fb = fallback[0];
    return fb ? { categoryId: fb.id, lifeCategory: fb.slug } : { categoryId: null, lifeCategory: 'pessoal' };
}

export function registerLifeTaskCategoryRoutes(app, requireAuth) {
    app.put('/api/life-task-categories/reorder', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            await ensureUserTaskCategories(uid);
            const raw = req.body?.order;
            if (!Array.isArray(raw) || raw.length < 1) {
                return res.status(400).json({ error: 'Lista de ordenação inválida' });
            }
            const order = raw.map((id) => String(id ?? '').trim()).filter(Boolean);
            if (order.length < 1) return res.status(400).json({ error: 'Lista de ordenação vazia' });

            const { rows: owned } = await query(`SELECT id FROM life_task_categories WHERE user_id = $1`, [uid]);
            const ownedSet = new Set(owned.map((r) => r.id));
            if (order.some((id) => !ownedSet.has(id))) {
                return res.status(400).json({ error: 'Área inválida na ordenação' });
            }
            const missing = owned.filter((r) => !order.includes(r.id));
            const fullOrder = [...order, ...missing.map((r) => r.id)];

            for (let i = 0; i < fullOrder.length; i += 1) {
                await query(
                    `UPDATE life_task_categories SET sort_order = $3, updated_at = NOW() WHERE id = $1 AND user_id = $2`,
                    [fullOrder[i], uid, i]
                );
            }

            res.json({ categories: await fetchUserLifeTaskCategories(uid) });
        } catch (e) {
            console.error('PUT /api/life-task-categories/reorder', e);
            res.status(500).json({ error: e.message || 'Erro ao reordenar áreas' });
        }
    });

    app.post('/api/life-task-categories', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            await ensureUserTaskCategories(uid);
            const label = String(req.body?.label ?? '').trim();
            if (!label) return res.status(400).json({ error: 'Nome da área obrigatório' });
            const color = normalizeCategoryColor(req.body?.color);
            const sortOrder = Number.isFinite(Number(req.body?.sortOrder)) ? Number(req.body.sortOrder) : 99;
            const baseSlug = slugifyCategoryLabel(label);
            const slug = await uniqueSlugForUser(uid, baseSlug);
            const id = crypto.randomUUID();
            const { rows } = await query(
                `INSERT INTO life_task_categories (id, user_id, slug, label, color, sort_order)
                 VALUES ($1,$2,$3,$4,$5,$6)
                 RETURNING id, user_id AS "userId", slug, label, color, sort_order AS "sortOrder"`,
                [id, uid, slug, label.slice(0, 80), color, sortOrder]
            );
            res.json(rows[0]);
        } catch (e) {
            console.error('POST /api/life-task-categories', e);
            res.status(500).json({ error: e.message || 'Erro ao criar área' });
        }
    });

    app.put('/api/life-task-categories/:id', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const { rows: existingRows } = await query(`${CAT_SELECT} WHERE id = $1 AND user_id = $2`, [
                req.params.id,
                uid
            ]);
            const existing = existingRows[0];
            if (!existing) return res.status(404).json({ error: 'Não encontrado' });

            const locked = isFixedTaskCategorySlug(existing.slug);
            if (locked && req.body?.label !== undefined) {
                const nextLabel = String(req.body.label ?? '').trim();
                if (nextLabel && nextLabel !== existing.label) {
                    return res.status(400).json({ error: 'Esta área é fixa do app e o nome não pode ser alterado.' });
                }
            }

            const label =
                req.body?.label !== undefined ? String(req.body.label ?? '').trim() || existing.label : existing.label;
            const color = req.body?.color !== undefined ? normalizeCategoryColor(req.body.color) : existing.color;
            const sortOrder =
                req.body?.sortOrder !== undefined && Number.isFinite(Number(req.body.sortOrder))
                    ? Number(req.body.sortOrder)
                    : existing.sortOrder;

            let slug = existing.slug;
            if (req.body?.label !== undefined && slugifyCategoryLabel(label) !== slugifyCategoryLabel(existing.label)) {
                slug = await uniqueSlugForUser(uid, slugifyCategoryLabel(label), existing.id);
            }

            const { rows } = await query(
                `UPDATE life_task_categories
                 SET label = $3, color = $4, sort_order = $5, slug = $6, updated_at = NOW()
                 WHERE id = $1 AND user_id = $2
                 RETURNING id, user_id AS "userId", slug, label, color, sort_order AS "sortOrder"`,
                [req.params.id, uid, label.slice(0, 80), color, sortOrder, slug]
            );

            await query(
                `UPDATE life_tasks SET life_category = $3 WHERE user_id = $1 AND category_id = $2`,
                [uid, req.params.id, slug]
            );

            res.json(rows[0]);
        } catch (e) {
            console.error('PUT /api/life-task-categories/:id', e);
            res.status(500).json({ error: e.message || 'Erro ao atualizar área' });
        }
    });

    app.delete('/api/life-task-categories/:id', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const { rows: existingRows } = await query(`SELECT id FROM life_task_categories WHERE id = $1 AND user_id = $2`, [
                req.params.id,
                uid
            ]);
            if (!existingRows[0]) return res.status(404).json({ error: 'Não encontrado' });

            const { rows: slugRows } = await query(`SELECT slug FROM life_task_categories WHERE id = $1 AND user_id = $2`, [
                req.params.id,
                uid
            ]);
            if (slugRows[0] && isFixedTaskCategorySlug(slugRows[0].slug)) {
                return res.status(400).json({ error: 'Esta área é fixa do app e não pode ser excluída.' });
            }

            const { rows: others } = await query(
                `SELECT id, slug FROM life_task_categories WHERE user_id = $1 AND id <> $2 ORDER BY sort_order ASC LIMIT 1`,
                [uid, req.params.id]
            );
            if (!others[0]) {
                return res.status(400).json({ error: 'Mantenha pelo menos uma área.' });
            }

            const reassign = others[0];
            await query(`UPDATE life_tasks SET category_id = $3, life_category = $4 WHERE user_id = $1 AND category_id = $2`, [
                uid,
                req.params.id,
                reassign.id,
                reassign.slug
            ]);

            await query(`DELETE FROM life_task_categories WHERE id = $1 AND user_id = $2`, [req.params.id, uid]);
            res.json({ ok: true, reassignCategoryId: reassign.id });
        } catch (e) {
            console.error('DELETE /api/life-task-categories/:id', e);
            res.status(500).json({ error: e.message || 'Erro ao excluir área' });
        }
    });
}