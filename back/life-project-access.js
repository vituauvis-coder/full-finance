import { query } from './db.js';

export async function userCanAccessProject(userId, projectId) {
    const { rows } = await query(
        `SELECT p.id
         FROM life_projects p
         LEFT JOIN life_project_members m ON m.project_id = p.id AND m.user_id = $2
         WHERE p.id = $1 AND (p.user_id = $2 OR m.user_id IS NOT NULL)
         LIMIT 1`,
        [projectId, userId]
    );
    return Boolean(rows[0]);
}

/** Dono do projeto ou membro editor/owner (não viewer). */
export async function userCanEditProject(userId, projectId) {
    const { rows } = await query(
        `SELECT p.id
         FROM life_projects p
         LEFT JOIN life_project_members m ON m.project_id = p.id AND m.user_id = $2
         WHERE p.id = $1
           AND (
             p.user_id = $2
             OR m.role IN ('owner', 'editor')
           )
         LIMIT 1`,
        [projectId, userId]
    );
    return Boolean(rows[0]);
}