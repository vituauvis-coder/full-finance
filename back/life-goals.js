import crypto from 'node:crypto';
import { query } from './db.js';
import { ensureGoalsSchema } from './migrations/ensure-goals-schema.js';
import {
    parseGoalObstacles,
    parseGoalTasks,
    serializeGoalObstacles,
    serializeGoalTasks
} from '../motor/metas/goal-detail-json.js';
import { normalizeMetaGoalKind, normalizeMetaQuarter } from '../motor/metas/goal-kinds.js';
import { normalizeMetaGoalIcon } from '../motor/metas/goal-icons.js';
import {
    normalizeGoalRow,
    parseGoalLinkedAccountIds,
    serializeGoalLinkedAccountIds
} from '../motor/metas/goal-linked-accounts.js';
import { normalizeGoalTypeKey } from '../motor/metas/goal-types.js';
import { normalizeMetaCategory } from '../motor/metas/goal-categories.js';
import { normalizeMetaQuadrant } from '../motor/metas/goal-quadrants.js';
import { clampProgressPercent, normalizeMetaStatus } from '../motor/metas/goal-lifecycle.js';

const GOALS_SELECT = `
    SELECT
        id,
        user_id AS "userId",
        name,
        target_amount AS "targetAmount",
        current_amount AS "currentAmount",
        goal_type AS "goalType",
        linked_account_ids AS "linkedAccountIds",
        life_category AS "lifeCategory",
        quadrant,
        progress_percent AS "progressPercent",
        status,
        goal_year AS "goalYear",
        description,
        obstacles,
        tasks,
        target_deadline AS "targetDeadline",
        quarter,
        goal_kind AS "goalKind",
        goal_icon AS "goalIcon"
    FROM goals`;

const GOALS_RETURNING = `
    id,
    user_id AS "userId",
    name,
    target_amount AS "targetAmount",
    current_amount AS "currentAmount",
    goal_type AS "goalType",
    linked_account_ids AS "linkedAccountIds",
    life_category AS "lifeCategory",
    quadrant,
    progress_percent AS "progressPercent",
    status,
    goal_year AS "goalYear",
    description,
    obstacles,
    tasks,
    target_deadline AS "targetDeadline",
    quarter,
    goal_kind AS "goalKind",
    goal_icon AS "goalIcon"`;

function enrichGoalRow(g) {
    const row = normalizeGoalRow(g);
    if (!row) return row;
    return {
        ...row,
        obstacles: parseGoalObstacles(g.obstacles),
        tasks: parseGoalTasks(g.tasks),
        goalKind: normalizeMetaGoalKind(row.goalKind),
        goalIcon: normalizeMetaGoalIcon(row.goalIcon),
        quarter: normalizeMetaQuarter(row.quarter)
    };
}

function parseDeadline(raw) {
    if (raw == null || raw === '') return null;
    const s = String(raw).trim().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function parseDetailPayload(body, existing = null) {
    const description =
        body.description !== undefined ? String(body.description ?? '').trim() : (existing?.description ?? '');
    let obstaclesPayload = existing?.obstacles ?? '[]';
    if (body.obstacles !== undefined) {
        obstaclesPayload = serializeGoalObstacles(parseGoalObstacles(body.obstacles));
    }
    let tasksPayload = existing?.tasks ?? '[]';
    if (body.tasks !== undefined) {
        tasksPayload = serializeGoalTasks(parseGoalTasks(body.tasks));
    }
    const targetDeadline =
        body.targetDeadline !== undefined
            ? parseDeadline(body.targetDeadline)
            : parseDeadline(existing?.targetDeadline);
    const quarter =
        body.quarter !== undefined ? normalizeMetaQuarter(body.quarter) : normalizeMetaQuarter(existing?.quarter);
    const goalKind =
        body.goalKind !== undefined
            ? normalizeMetaGoalKind(body.goalKind)
            : normalizeMetaGoalKind(existing?.goalKind);
    const goalIcon =
        body.goalIcon !== undefined
            ? normalizeMetaGoalIcon(body.goalIcon)
            : normalizeMetaGoalIcon(existing?.goalIcon);

    return { description, obstacles: obstaclesPayload, tasks: tasksPayload, targetDeadline, quarter, goalKind, goalIcon };
}

export async function fetchUserGoals(userId) {
    await ensureGoalsSchema();
    const { rows } = await query(`${GOALS_SELECT} WHERE user_id = $1 ORDER BY LOWER(TRIM(name)) ASC`, [userId]);
    return rows.map(enrichGoalRow);
}

async function filterLinkedAccountIds(uid, rawIds) {
    const ids = Array.isArray(rawIds) ? rawIds.map(String).filter(Boolean) : [];
    if (!ids.length) return [];
    const { rows: valid } = await query(`SELECT id FROM accounts WHERE user_id = $1 AND id = ANY($2::uuid[])`, [
        uid,
        ids
    ]);
    const allowed = new Set(valid.map((v) => v.id));
    return ids.filter((id) => allowed.has(id));
}

function parseGoalYear(raw, fallback = new Date().getFullYear()) {
    const y = parseInt(String(raw ?? ''), 10);
    return Number.isFinite(y) && y >= 1970 && y <= 2100 ? y : fallback;
}

function parseMatrixPayload(body, existing = null) {
    return {
        lifeCategory: normalizeMetaCategory(
            body.lifeCategory !== undefined ? body.lifeCategory : existing?.lifeCategory
        ),
        quadrant: normalizeMetaQuadrant(body.quadrant !== undefined ? body.quadrant : existing?.quadrant),
        progressPercent: clampProgressPercent(
            body.progressPercent !== undefined ? body.progressPercent : existing?.progressPercent ?? 0
        ),
        status: normalizeMetaStatus(body.status !== undefined ? body.status : existing?.status),
        goalYear: parseGoalYear(body.goalYear !== undefined ? body.goalYear : existing?.goalYear)
    };
}

export async function detachGoalsFromAccount(client, uid, accountId) {
    await ensureGoalsSchema();
    const { rows: goals } = await client.query(
        `SELECT id, linked_account_ids AS "linkedAccountIds" FROM goals WHERE user_id = $1`,
        [uid]
    );
    for (const g of goals) {
        const ids = parseGoalLinkedAccountIds(g.linkedAccountIds);
        if (!ids.includes(accountId)) continue;
        const next = ids.filter((id) => id !== accountId);
        await client.query(`UPDATE goals SET linked_account_ids = $2, updated_at = NOW() WHERE id = $1 AND user_id = $3`, [
            g.id,
            serializeGoalLinkedAccountIds(next),
            uid
        ]);
    }
}

export function registerLifeGoalsRoutes(app, requireAuth) {
    app.post('/api/goals', requireAuth, async (req, res) => {
        try {
            await ensureGoalsSchema();
            const uid = req.session.userId;
            const filtered = await filterLinkedAccountIds(uid, req.body.linkedAccountIds);

            const name = String(req.body.name || '').trim();
            if (!name) return res.status(400).json({ error: 'Nome obrigatório' });

            const targetAmount =
                req.body.targetAmount !== undefined ? parseFloat(req.body.targetAmount) : 1;
            const currentAmount =
                req.body.currentAmount !== undefined ? parseFloat(req.body.currentAmount) || 0 : 0;
            if (Number.isNaN(targetAmount) || targetAmount <= 0) {
                return res.status(400).json({ error: 'Valor da meta inválido' });
            }
            if (Number.isNaN(currentAmount) || currentAmount < 0) {
                return res.status(400).json({ error: 'Já guardado inválido' });
            }

            const matrix = parseMatrixPayload(req.body);
            const detail = parseDetailPayload(req.body);

            const id = crypto.randomUUID();
            const { rows } = await query(
                `INSERT INTO goals (
                    id, user_id, name, target_amount, current_amount, goal_type, linked_account_ids,
                    life_category, quadrant, progress_percent, status, goal_year,
                    description, obstacles, tasks, target_deadline, quarter, goal_kind, goal_icon
                 ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
                 RETURNING ${GOALS_RETURNING}`,
                [
                    id,
                    uid,
                    name.slice(0, 200),
                    targetAmount,
                    currentAmount,
                    normalizeGoalTypeKey(req.body.goalType),
                    serializeGoalLinkedAccountIds(filtered),
                    matrix.lifeCategory,
                    matrix.quadrant,
                    matrix.progressPercent,
                    matrix.status,
                    matrix.goalYear,
                    detail.description,
                    detail.obstacles,
                    detail.tasks,
                    detail.targetDeadline,
                    detail.quarter || null,
                    detail.goalKind,
                    detail.goalIcon
                ]
            );
            res.json(enrichGoalRow(rows[0]));
        } catch (e) {
            console.error('POST /api/goals', e);
            res.status(500).json({ error: e.message || 'Erro ao salvar meta' });
        }
    });

    app.put('/api/goals/:id', requireAuth, async (req, res) => {
        try {
            await ensureGoalsSchema();
            const uid = req.session.userId;
            const { rows: existingRows } = await query(`${GOALS_SELECT} WHERE id = $1 AND user_id = $2`, [
                req.params.id,
                uid
            ]);
            const existing = existingRows[0] || null;
            if (!existing) return res.status(404).json({ error: 'Não encontrado' });

            let linkedPayload = existing.linkedAccountIds;
            if (req.body.linkedAccountIds !== undefined) {
                const filtered = await filterLinkedAccountIds(uid, req.body.linkedAccountIds);
                linkedPayload = serializeGoalLinkedAccountIds(filtered);
            }

            const nextName =
                req.body.name !== undefined ? String(req.body.name || '').trim() || existing.name : existing.name;
            const nextTarget =
                req.body.targetAmount !== undefined ? parseFloat(req.body.targetAmount) : existing.targetAmount;
            const nextCurrent =
                req.body.currentAmount !== undefined
                    ? parseFloat(req.body.currentAmount) || 0
                    : existing.currentAmount;
            const nextType =
                req.body.goalType !== undefined ? normalizeGoalTypeKey(req.body.goalType) : existing.goalType;

            if (Number.isNaN(nextTarget) || nextTarget <= 0) {
                return res.status(400).json({ error: 'Valor da meta inválido' });
            }
            if (Number.isNaN(nextCurrent) || nextCurrent < 0) {
                return res.status(400).json({ error: 'Já guardado inválido' });
            }

            const matrix = parseMatrixPayload(req.body, existing);
            const detail = parseDetailPayload(req.body, existing);

            const { rows: updatedRows } = await query(
                `UPDATE goals
                 SET name = $3,
                     target_amount = $4,
                     current_amount = $5,
                     goal_type = $6,
                     linked_account_ids = $7,
                     life_category = $8,
                     quadrant = $9,
                     progress_percent = $10,
                     status = $11,
                     goal_year = $12,
                     description = $13,
                     obstacles = $14,
                     tasks = $15,
                     target_deadline = $16,
                     quarter = $17,
                     goal_kind = $18,
                     goal_icon = $19,
                     updated_at = NOW()
                 WHERE id = $1 AND user_id = $2
                 RETURNING ${GOALS_RETURNING}`,
                [
                    req.params.id,
                    uid,
                    nextName.slice(0, 200),
                    nextTarget,
                    nextCurrent,
                    nextType,
                    linkedPayload,
                    matrix.lifeCategory,
                    matrix.quadrant,
                    matrix.progressPercent,
                    matrix.status,
                    matrix.goalYear,
                    detail.description,
                    detail.obstacles,
                    detail.tasks,
                    detail.targetDeadline,
                    detail.quarter || null,
                    detail.goalKind,
                    detail.goalIcon
                ]
            );
            res.json(enrichGoalRow(updatedRows[0]));
        } catch (e) {
            console.error('PUT /api/goals/:id', e);
            res.status(500).json({ error: e.message || 'Erro ao atualizar meta' });
        }
    });

    app.delete('/api/goals/:id', requireAuth, async (req, res) => {
        try {
            await ensureGoalsSchema();
            const uid = req.session.userId;
            const { rows: existingRows } = await query(`SELECT id FROM goals WHERE id = $1 AND user_id = $2`, [
                req.params.id,
                uid
            ]);
            if (!existingRows[0]) return res.status(404).json({ error: 'Não encontrado' });
            await query(`DELETE FROM goals WHERE id = $1 AND user_id = $2`, [req.params.id, uid]);
            res.json({ ok: true });
        } catch (e) {
            console.error('DELETE /api/goals/:id', e);
            res.status(500).json({ error: e.message || 'Erro ao excluir meta' });
        }
    });
}