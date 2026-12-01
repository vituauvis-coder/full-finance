import crypto from 'node:crypto';
import { query } from './db.js';
import { ensureTasksSchema } from './migrations/ensure-tasks-schema.js';
import { parseGoalTasks } from '../motor/tarefas/task-detail-json.js';
import {
    normalizeProjectBoardStatus,
    projectBoardAccent,
    normalizeProjectPriority,
    normalizeProjectRole
} from '../motor/tarefas/project-board.js';
import { userCanAccessProject, userCanEditProject } from './life-project-access.js';
import { deleteLifeProjectFromGoogle, syncLifeProjectToGoogle } from './google-calendar/sync.js';
import { upsertUserLifeProjectTags } from './life-project-tags.js';

export { userCanAccessProject };

function parseTags(raw) {
    if (Array.isArray(raw)) {
        return raw.map((t) => String(t ?? '').trim()).filter(Boolean).slice(0, 12);
    }
    if (typeof raw === 'string') {
        try {
            const parsed = JSON.parse(raw);
            return parseTags(parsed);
        } catch {
            return [];
        }
    }
    return [];
}

function serializeTags(tags) {
    return JSON.stringify(parseTags(tags));
}

function parseDate(raw) {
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
    return parseDate(raw);
}

function enrichProjectRow(row, counts = null) {
    if (!row) return row;
    return {
        ...row,
        priority: normalizeProjectPriority(row.priority),
        boardStatus: normalizeProjectBoardStatus(row.boardStatus ?? row.board_status),
        tags: parseTags(row.tags),
        archived: Boolean(row.archived),
        startDate: formatDateOut(row.startDate),
        dueDate: formatDateOut(row.dueDate),
        taskCount: counts ? Number(counts.total) || 0 : Number(row.taskCount) || 0,
        taskCountsByColumn: counts?.byColumn ?? row.taskCountsByColumn ?? {}
    };
}

async function fetchProjectTaskCounts(projectIds) {
    if (!projectIds.length) return new Map();
    const { rows } = await query(
        `SELECT project_id AS "projectId",
                project_board_status AS status,
                COUNT(*)::int AS n
         FROM life_tasks
         WHERE project_id = ANY($1::uuid[])
         GROUP BY project_id, project_board_status`,
        [projectIds]
    );
    const map = new Map();
    for (const id of projectIds) {
        map.set(id, { total: 0, byColumn: {} });
    }
    for (const r of rows) {
        const entry = map.get(r.projectId);
        if (!entry) continue;
        const col = normalizeProjectBoardStatus(r.status);
        entry.byColumn[col] = r.n;
        entry.total += r.n;
    }
    return map;
}

async function fetchProjectMembers(projectId) {
    const { rows } = await query(
        `SELECT m.id,
                m.user_id AS "userId",
                m.role,
                u.name,
                u.email,
                u.profile_photo_url AS "profilePhotoURL"
         FROM life_project_members m
         JOIN users u ON u.id = m.user_id
         WHERE m.project_id = $1
         ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END, LOWER(COALESCE(u.name, u.email))`,
        [projectId]
    );
    return rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        role: normalizeProjectRole(r.role),
        name: r.name,
        email: r.email,
        profilePhotoURL: r.profilePhotoURL
    }));
}

async function fetchProjectById(userId, projectId) {
    const allowed = await userCanAccessProject(userId, projectId);
    if (!allowed) return null;
    const { rows } = await query(
        `SELECT p.id,
                p.user_id AS "userId",
                p.title,
                p.description,
                p.priority,
                p.accent_color AS "accentColor",
                p.start_date AS "startDate",
                p.due_date AS "dueDate",
                p.tags,
                p.board_status AS "boardStatus",
                p.archived,
                p.created_at AS "createdAt",
                p.updated_at AS "updatedAt"
         FROM life_projects p
         WHERE p.id = $1`,
        [projectId]
    );
    if (!rows[0]) return null;
    const counts = await fetchProjectTaskCounts([projectId]);
    const members = await fetchProjectMembers(projectId);
    return enrichProjectRowWithMembers(rows[0], counts.get(projectId) ?? null, members);
}

function enrichProjectRowWithMembers(row, counts, members) {
    const base = enrichProjectRow(row, counts);
    return { ...base, members: members ?? [] };
}

export async function fetchUserLifeProjects(userId) {
    await ensureTasksSchema();
    const { rows } = await query(
        `SELECT DISTINCT p.id,
                p.user_id AS "userId",
                p.title,
                p.description,
                p.priority,
                p.accent_color AS "accentColor",
                p.start_date AS "startDate",
                p.due_date AS "dueDate",
                p.tags,
                p.board_status AS "boardStatus",
                p.archived,
                p.created_at AS "createdAt",
                p.updated_at AS "updatedAt"
         FROM life_projects p
         LEFT JOIN life_project_members m ON m.project_id = p.id
         WHERE p.user_id = $1 OR m.user_id = $1
         ORDER BY p.archived ASC, p.updated_at DESC`,
        [userId]
    );
    const ids = rows.map((r) => r.id);
    const counts = await fetchProjectTaskCounts(ids);
    const enriched = await Promise.all(
        rows.map(async (r) => {
            const members = await fetchProjectMembers(r.id);
            return enrichProjectRowWithMembers(r, counts.get(r.id) ?? null, members);
        })
    );
    return enriched;
}

export function registerLifeProjectsRoutes(app, requireAuth) {
    app.post('/api/life-projects', requireAuth, async (req, res) => {
        try {
            await ensureTasksSchema();
            const uid = req.session.userId;
            const title = String(req.body?.title ?? '').trim();
            if (!title) return res.status(400).json({ error: 'Título obrigatório' });
            const id = crypto.randomUUID();
            const tags = serializeTags(req.body?.tags);
            const priority = normalizeProjectPriority(req.body?.priority);
            const description = String(req.body?.description ?? '').trim();
            const startDate = parseDate(req.body?.startDate);
            const dueDate = parseDate(req.body?.dueDate);
            const boardStatus = normalizeProjectBoardStatus(req.body?.boardStatus);
            const accentFromBoard = projectBoardAccent(boardStatus);

            await query(
                `INSERT INTO life_projects (
                    id, user_id, title, description, priority, accent_color, start_date, due_date, tags, board_status
                 ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
                [id, uid, title.slice(0, 200), description, priority, accentFromBoard, startDate, dueDate, tags, boardStatus]
            );
            await query(
                `INSERT INTO life_project_members (id, project_id, user_id, role) VALUES ($1,$2,$3,'owner')`,
                [crypto.randomUUID(), id, uid]
            );
            await upsertUserLifeProjectTags(uid, parseTags(req.body?.tags));
            const project = await fetchProjectById(uid, id);
            void syncLifeProjectToGoogle(uid, project);
            res.json(project);
        } catch (e) {
            console.error('POST /api/life-projects', e);
            res.status(500).json({ error: e.message || 'Erro ao criar projeto' });
        }
    });

    app.put('/api/life-projects/:id', requireAuth, async (req, res) => {
        try {
            await ensureTasksSchema();
            const uid = req.session.userId;
            const projectId = req.params.id;
            const existing = await fetchProjectById(uid, projectId);
            if (!existing) return res.status(404).json({ error: 'Não encontrado' });

            const canEdit = await userCanEditProject(uid, projectId);
            if (!canEdit) return res.status(403).json({ error: 'Sem permissão para editar este projeto' });

            const sets = [];
            const params = [projectId];
            let n = 2;

            const push = (column, value) => {
                sets.push(`${column} = $${n}`);
                params.push(value);
                n += 1;
            };

            if (req.body?.title !== undefined) {
                const title = String(req.body.title ?? '').trim();
                if (!title) return res.status(400).json({ error: 'Título obrigatório' });
                push('title', title.slice(0, 200));
            }

            if (req.body?.description !== undefined) {
                push('description', String(req.body.description ?? '').trim());
            }

            if (req.body?.priority !== undefined) {
                push('priority', normalizeProjectPriority(req.body.priority));
            }

            if (req.body?.startDate !== undefined) {
                push('start_date', parseDate(req.body.startDate));
            }

            if (req.body?.dueDate !== undefined) {
                push('due_date', parseDate(req.body.dueDate));
            }

            if (req.body?.tags !== undefined) {
                push('tags', serializeTags(req.body.tags));
            }

            if (req.body?.archived !== undefined) {
                push('archived', Boolean(req.body.archived));
            }

            const boardRaw = req.body?.boardStatus ?? req.body?.board_status;
            if (boardRaw !== undefined) {
                const boardStatus = normalizeProjectBoardStatus(boardRaw);
                push('board_status', boardStatus);
                push('accent_color', projectBoardAccent(boardStatus));
            } else if (req.body?.accentColor !== undefined) {
                push('accent_color', String(req.body.accentColor ?? '').trim().slice(0, 24));
            }

            if (!sets.length) {
                const wantedBoard = req.body?.boardStatus ?? req.body?.board_status;
                if (wantedBoard !== undefined) {
                    return res.status(503).json({
                        error: 'Servidor desatualizado — reinicie o back-end (npm run dev) e tente de novo.'
                    });
                }
                return res.json(existing);
            }

            sets.push('updated_at = NOW()');

            const { rowCount } = await query(
                `UPDATE life_projects SET ${sets.join(', ')} WHERE id = $1`,
                params
            );

            if (!rowCount) return res.status(404).json({ error: 'Não encontrado' });

            if (req.body?.tags !== undefined) {
                await upsertUserLifeProjectTags(uid, parseTags(req.body.tags));
            }

            const updated = await fetchProjectById(uid, projectId);
            void syncLifeProjectToGoogle(uid, updated);
            res.json(updated);
        } catch (e) {
            console.error('PUT /api/life-projects/:id', e);
            res.status(500).json({ error: e.message || 'Erro ao atualizar projeto' });
        }
    });

    app.post('/api/life-projects/:id/members', requireAuth, async (req, res) => {
        try {
            await ensureTasksSchema();
            const uid = req.session.userId;
            const projectId = req.params.id;
            const project = await fetchProjectById(uid, projectId);
            if (!project) return res.status(404).json({ error: 'Não encontrado' });
            if (project.userId !== uid) return res.status(403).json({ error: 'Só o dono convida membros' });

            let memberUserId = String(req.body?.userId ?? '').trim();
            if (!memberUserId) {
                const email = String(req.body?.email ?? '')
                    .trim()
                    .toLowerCase();
                if (!email || !email.includes('@')) {
                    return res.status(400).json({ error: 'Informe o usuário ou um e-mail válido.' });
                }
                const { rows: byEmail } = await query(`SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1`, [email]);
                if (!byEmail[0]) {
                    return res.status(404).json({ error: 'Nenhuma conta com este e-mail. A pessoa precisa estar cadastrada no app.' });
                }
                memberUserId = byEmail[0].id;
            }
            const role = normalizeProjectRole(req.body?.role);
            if (role === 'owner') return res.status(400).json({ error: 'Papel inválido' });
            if (memberUserId === uid) {
                return res.status(400).json({ error: 'Você já é dono deste projeto.' });
            }

            const { rows: userRows } = await query(`SELECT id FROM users WHERE id = $1`, [memberUserId]);
            if (!userRows[0]) return res.status(404).json({ error: 'Usuário não encontrado' });

            await query(
                `INSERT INTO life_project_members (id, project_id, user_id, role)
                 VALUES ($1,$2,$3,$4)
                 ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
                [crypto.randomUUID(), projectId, memberUserId, role]
            );
            res.json(await fetchProjectById(uid, projectId));
        } catch (e) {
            console.error('POST /api/life-projects/:id/members', e);
            res.status(500).json({ error: e.message || 'Erro ao convidar' });
        }
    });

    app.delete('/api/life-projects/:id', requireAuth, async (req, res) => {
        try {
            await ensureTasksSchema();
            const uid = req.session.userId;
            const projectId = req.params.id;
            const { rows: ownerRows } = await query(`SELECT user_id FROM life_projects WHERE id = $1`, [projectId]);
            if (!ownerRows[0]) return res.status(404).json({ error: 'Não encontrado' });
            if (ownerRows[0].user_id !== uid) {
                return res.status(403).json({ error: 'Só o dono pode excluir o projeto' });
            }

            await query(
                `UPDATE life_tasks SET project_id = NULL, project_board_status = 'backlog' WHERE project_id = $1`,
                [projectId]
            );
            await query(`DELETE FROM life_projects WHERE id = $1`, [projectId]);
            void deleteLifeProjectFromGoogle(uid, projectId);
            res.json({ ok: true });
        } catch (e) {
            console.error('DELETE /api/life-projects/:id', e);
            res.status(500).json({ error: e.message || 'Erro ao excluir projeto' });
        }
    });

    app.delete('/api/life-projects/:id/members/:memberUserId', requireAuth, async (req, res) => {
        try {
            await ensureTasksSchema();
            const uid = req.session.userId;
            const projectId = req.params.id;
            const project = await fetchProjectById(uid, projectId);
            if (!project) return res.status(404).json({ error: 'Não encontrado' });
            if (project.userId !== uid) return res.status(403).json({ error: 'Sem permissão' });
            const targetId = req.params.memberUserId;
            if (targetId === uid) return res.status(400).json({ error: 'Não é possível remover o dono' });

            await query(`DELETE FROM life_project_members WHERE project_id = $1 AND user_id = $2`, [projectId, targetId]);
            res.json(await fetchProjectById(uid, projectId));
        } catch (e) {
            console.error('DELETE /api/life-projects/:id/members', e);
            res.status(500).json({ error: e.message || 'Erro ao remover membro' });
        }
    });
}