import crypto from 'node:crypto';
import { query } from './db.js';
import { ensureTasksSchema } from './migrations/ensure-tasks-schema.js';
import { ensureUserTaskCategories, resolveTaskCategoryId } from './life-task-categories.js';
import { parseGoalTasks, serializeGoalTasks } from '../motor/tarefas/task-detail-json.js';
import { normalizeCategoryColor } from '../motor/tarefas/category-color.js';
import { normalizeTaskPriority } from '../motor/tarefas/task-priority.js';
import { normalizeTaskStatus } from '../motor/tarefas/task-lifecycle.js';
import { taskCarryOverOnComplete } from '../motor/tarefas/task-carry-over.js';
import { dayKey } from '../motor/viagens/calendar-format.js';
import { normalizeProjectBoardStatus } from '../motor/tarefas/project-board.js';
import {
    normalizeTaskRecurrenceRule,
    parseTaskRecurrenceRule,
    serializeTaskRecurrenceRule,
    taskRecurrenceIsActive
} from '../motor/tarefas/task-recurrence.js';
import { userCanAccessProject } from './life-project-access.js';
import { deleteLifeTaskFromGoogle, syncLifeTaskToGoogle } from './google-calendar/sync.js';

const TASKS_JOIN = `
    SELECT
        t.id,
        t.user_id AS "userId",
        t.title,
        t.category_id AS "categoryId",
        t.life_category AS "lifeCategory",
        c.label AS "categoryLabel",
        c.color AS "categoryColor",
        t.status,
        t.priority,
        t.description,
        t.subtasks,
        t.start_date AS "startDate",
        t.due_date AS "dueDate",
        t.due_time_start AS "dueTimeStart",
        t.due_time_end AS "dueTimeEnd",
        t.recurrence_rule AS "recurrenceRule",
        t.pinned,
        t.project_id AS "projectId",
        t.project_board_status AS "projectBoardStatus",
        t.created_at AS "createdAt",
        t.updated_at AS "updatedAt"
    FROM life_tasks t
    LEFT JOIN life_task_categories c ON c.id = t.category_id AND c.user_id = t.user_id`;

const TASKS_RETURNING = `
    id,
    user_id AS "userId",
    title,
    category_id AS "categoryId",
    life_category AS "lifeCategory",
    status,
    priority,
    description,
    subtasks,
    start_date AS "startDate",
    due_date AS "dueDate",
    due_time_start AS "dueTimeStart",
    due_time_end AS "dueTimeEnd",
    recurrence_rule AS "recurrenceRule",
    pinned,
    project_id AS "projectId",
    project_board_status AS "projectBoardStatus",
    created_at AS "createdAt",
    updated_at AS "updatedAt"`;

function parseDueDate(raw) {
    if (raw == null || raw === '') return null;
    const s = String(raw).trim().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function formatDateOut(raw) {
    if (raw == null || raw === '') return null;
    if (raw instanceof Date) {
        if (Number.isNaN(raw.getTime())) return null;
        const y = raw.getFullYear();
        const m = String(raw.getMonth() + 1).padStart(2, '0');
        const d = String(raw.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    return parseDueDate(raw);
}

function parseTimeSlot(raw) {
    if (raw == null || raw === '') return null;
    const s = String(raw).trim();
    if (/^\d{2}:\d{2}$/.test(s)) return s;
    if (/^\d{2}:\d{2}:\d{2}$/.test(s)) return s.slice(0, 5);
    return null;
}

function enrichTaskRow(row) {
    if (!row) return row;
    const subtasksDone = parseGoalTasks(row.subtasks).filter((s) => s.done).length;
    const subtasksTotal = parseGoalTasks(row.subtasks).length;
    return {
        ...row,
        lifeCategory: row.lifeCategory ?? 'pessoal',
        categoryColor: row.categoryColor ? normalizeCategoryColor(row.categoryColor) : null,
        status: normalizeTaskStatus(row.status),
        priority: normalizeTaskPriority(row.priority),
        subtasks: parseGoalTasks(row.subtasks),
        startDate: formatDateOut(row.startDate),
        dueDate: formatDateOut(row.dueDate),
        recurrenceRule: row.recurrenceRule ? String(row.recurrenceRule) : null,
        pinned: Boolean(row.pinned),
        subtasksDone,
        subtasksTotal,
        projectBoardStatus: row.projectId ? normalizeProjectBoardStatus(row.projectBoardStatus) : null
    };
}

function parseTaskFields(body, existing = null) {
    const title =
        body.title !== undefined ? String(body.title ?? '').trim() : String(existing?.title ?? '').trim();
    const status = normalizeTaskStatus(body.status !== undefined ? body.status : existing?.status);
    const priority = normalizeTaskPriority(body.priority !== undefined ? body.priority : existing?.priority);
    const description =
        body.description !== undefined ? String(body.description ?? '').trim() : (existing?.description ?? '');
    let subtasksPayload = '[]';
    if (body.subtasks !== undefined) {
        subtasksPayload = serializeGoalTasks(parseGoalTasks(body.subtasks));
    } else if (existing?.subtasks != null) {
        subtasksPayload = serializeGoalTasks(parseGoalTasks(existing.subtasks));
    }
    let startDate =
        body.startDate !== undefined ? parseDueDate(body.startDate) : parseDueDate(existing?.startDate);
    let dueDate = body.dueDate !== undefined ? parseDueDate(body.dueDate) : parseDueDate(existing?.dueDate);
    if (startDate && dueDate && startDate > dueDate) {
        const swap = startDate;
        startDate = dueDate;
        dueDate = swap;
    }
    if (startDate && dueDate && startDate === dueDate) startDate = null;
    const dueTimeStart =
        body.dueTimeStart !== undefined
            ? parseTimeSlot(body.dueTimeStart)
            : parseTimeSlot(existing?.dueTimeStart);
    const dueTimeEnd =
        body.dueTimeEnd !== undefined ? parseTimeSlot(body.dueTimeEnd) : parseTimeSlot(existing?.dueTimeEnd);
    const pinned = body.pinned !== undefined ? Boolean(body.pinned) : Boolean(existing?.pinned);
    let projectId = existing?.projectId ?? null;
    if (body.projectId !== undefined) {
        projectId = body.projectId ? String(body.projectId).trim() : null;
    }
    let recurrenceRule = existing?.recurrenceRule ? String(existing.recurrenceRule) : null;
    if (body.recurrenceRule !== undefined) {
        if (body.recurrenceRule == null || body.recurrenceRule === '') {
            recurrenceRule = null;
        } else if (typeof body.recurrenceRule === 'object') {
            recurrenceRule = serializeTaskRecurrenceRule(normalizeTaskRecurrenceRule(body.recurrenceRule));
        } else {
            const parsed = parseTaskRecurrenceRule(body.recurrenceRule);
            recurrenceRule = serializeTaskRecurrenceRule(parsed);
        }
    }
    let projectBoardStatus = existing?.projectBoardStatus ?? 'backlog';
    if (body.projectBoardStatus !== undefined) {
        projectBoardStatus = normalizeProjectBoardStatus(body.projectBoardStatus);
    } else if (projectId && !existing?.projectId) {
        projectBoardStatus = 'backlog';
    }

    return {
        title,
        status,
        priority,
        description,
        subtasks: subtasksPayload,
        startDate,
        dueDate,
        dueTimeStart,
        dueTimeEnd,
        recurrenceRule,
        pinned,
        projectId,
        projectBoardStatus
    };
}

async function fetchTaskById(userId, taskId) {
    const { rows } = await query(`${TASKS_JOIN} WHERE t.id = $1 AND t.user_id = $2`, [taskId, userId]);
    return enrichTaskRow(rows[0] || null);
}

function applyCarryOverOnComplete(fields, existing, body) {
    if (normalizeTaskStatus(fields.status) !== 'feita') return fields;
    if (normalizeTaskStatus(existing?.status) === 'feita') return fields;

    const existingDue = parseDueDate(existing?.dueDate);
    const existingStart = parseDueDate(existing?.startDate);
    const bodyDue = body?.dueDate !== undefined ? parseDueDate(body.dueDate) : existingDue;
    const bodyStart = body?.startDate !== undefined ? parseDueDate(body.startDate) : existingStart;
    const userChangedDates = bodyDue !== existingDue || bodyStart !== existingStart;
    if (userChangedDates) return fields;
    if (taskRecurrenceIsActive(existing?.recurrenceRule)) return fields;

    const patch = taskCarryOverOnComplete(existing, dayKey(new Date()));
    if (patch.dueDate !== undefined) fields.dueDate = parseDueDate(patch.dueDate);
    if ('startDate' in patch) {
        fields.startDate = patch.startDate === null ? null : parseDueDate(patch.startDate);
    }
    return fields;
}

export async function fetchUserLifeTasks(userId) {
    await ensureUserTaskCategories(userId);
    const { rows } = await query(
        `${TASKS_JOIN} WHERE t.user_id = $1 ORDER BY t.pinned DESC, t.due_date ASC NULLS LAST, LOWER(TRIM(t.title)) ASC`,
        [userId]
    );
    return rows.map(enrichTaskRow);
}

export function registerLifeTasksRoutes(app, requireAuth) {
    app.post('/api/life-tasks', requireAuth, async (req, res) => {
        try {
            await ensureTasksSchema();
            const uid = req.session.userId;
            const fields = parseTaskFields(req.body);
            if (!fields.title) return res.status(400).json({ error: 'Título obrigatório' });

            const cat = await resolveTaskCategoryId(uid, {
                categoryId: req.body?.categoryId,
                lifeCategory: req.body?.lifeCategory
            });

            if (fields.projectId) {
                const ok = await userCanAccessProject(uid, fields.projectId);
                if (!ok) return res.status(403).json({ error: 'Projeto inacessível' });
            }

            const id = crypto.randomUUID();
            await query(
                `INSERT INTO life_tasks (
                    id, user_id, title, category_id, life_category, status, priority,
                    description, subtasks, start_date, due_date, due_time_start, due_time_end, recurrence_rule, pinned,
                    project_id, project_board_status
                 ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
                [
                    id,
                    uid,
                    fields.title.slice(0, 200),
                    cat.categoryId,
                    cat.lifeCategory,
                    fields.status,
                    fields.priority,
                    fields.description,
                    fields.subtasks,
                    fields.startDate,
                    fields.dueDate,
                    fields.dueTimeStart,
                    fields.dueTimeEnd,
                    fields.recurrenceRule,
                    fields.pinned,
                    fields.projectId,
                    fields.projectId ? fields.projectBoardStatus : 'backlog'
                ]
            );
            const created = await fetchTaskById(uid, id);
            await syncLifeTaskToGoogle(uid, created);
            res.json(created);
        } catch (e) {
            console.error('POST /api/life-tasks', e);
            res.status(500).json({ error: e.message || 'Erro ao criar tarefa' });
        }
    });

    app.put('/api/life-tasks/:id', requireAuth, async (req, res) => {
        try {
            await ensureTasksSchema();
            const uid = req.session.userId;
            const existing = await fetchTaskById(uid, req.params.id);
            if (!existing) return res.status(404).json({ error: 'Não encontrado' });

            let fields = parseTaskFields(req.body, existing);
            if (!fields.title) return res.status(400).json({ error: 'Título obrigatório' });
            fields = applyCarryOverOnComplete(fields, existing, req.body);

            const cat = await resolveTaskCategoryId(uid, {
                categoryId: req.body?.categoryId !== undefined ? req.body.categoryId : existing.categoryId,
                lifeCategory: req.body?.lifeCategory !== undefined ? req.body.lifeCategory : existing.lifeCategory
            });

            if (fields.projectId) {
                const ok = await userCanAccessProject(uid, fields.projectId);
                if (!ok) return res.status(403).json({ error: 'Projeto inacessível' });
            }

            await query(
                `UPDATE life_tasks
                 SET title = $3,
                     category_id = $4,
                     life_category = $5,
                     status = $6,
                     priority = $7,
                     description = $8,
                     subtasks = $9,
                     start_date = $10,
                     due_date = $11,
                     due_time_start = $12,
                     due_time_end = $13,
                     recurrence_rule = $14,
                     pinned = $15,
                     project_id = $16,
                     project_board_status = $17,
                     updated_at = NOW()
                 WHERE id = $1 AND user_id = $2`,
                [
                    req.params.id,
                    uid,
                    fields.title.slice(0, 200),
                    cat.categoryId,
                    cat.lifeCategory,
                    fields.status,
                    fields.priority,
                    fields.description,
                    fields.subtasks,
                    fields.startDate,
                    fields.dueDate,
                    fields.dueTimeStart,
                    fields.dueTimeEnd,
                    fields.recurrenceRule,
                    fields.pinned,
                    fields.projectId,
                    fields.projectId ? fields.projectBoardStatus : 'backlog'
                ]
            );
            const updated = await fetchTaskById(uid, req.params.id);
            await syncLifeTaskToGoogle(uid, updated);
            res.json(updated);
        } catch (e) {
            console.error('PUT /api/life-tasks/:id', e);
            res.status(500).json({ error: e.message || 'Erro ao atualizar tarefa' });
        }
    });

    app.delete('/api/life-tasks/:id', requireAuth, async (req, res) => {
        try {
            await ensureTasksSchema();
            const uid = req.session.userId;
            const { rows } = await query(`DELETE FROM life_tasks WHERE id = $1 AND user_id = $2 RETURNING id`, [
                req.params.id,
                uid
            ]);
            if (!rows[0]) return res.status(404).json({ error: 'Não encontrado' });
            void deleteLifeTaskFromGoogle(uid, req.params.id);
            res.json({ ok: true });
        } catch (e) {
            console.error('DELETE /api/life-tasks/:id', e);
            res.status(500).json({ error: e.message || 'Erro ao excluir tarefa' });
        }
    });
}