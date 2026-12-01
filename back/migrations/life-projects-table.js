import { query } from '../db.js';

let ready = false;

async function ensureLifeProjectsColumns() {
    await query(`
        ALTER TABLE life_projects
            ADD COLUMN IF NOT EXISTS description TEXT,
            ADD COLUMN IF NOT EXISTS priority VARCHAR(16) NOT NULL DEFAULT 'media',
            ADD COLUMN IF NOT EXISTS accent_color VARCHAR(24) NOT NULL DEFAULT '#6c8cff',
            ADD COLUMN IF NOT EXISTS start_date DATE,
            ADD COLUMN IF NOT EXISTS due_date DATE,
            ADD COLUMN IF NOT EXISTS tags TEXT DEFAULT '[]',
            ADD COLUMN IF NOT EXISTS board_status VARCHAR(24) NOT NULL DEFAULT 'backlog',
            ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    `);
}

async function ensureLifeTaskProjectColumns() {
    await query(`
        ALTER TABLE life_tasks
            ADD COLUMN IF NOT EXISTS project_id UUID,
            ADD COLUMN IF NOT EXISTS project_board_status VARCHAR(24) NOT NULL DEFAULT 'backlog'
    `);
    await query(`
        CREATE INDEX IF NOT EXISTS life_tasks_project_id_idx ON life_tasks(project_id)
    `);
}

export async function ensureLifeProjectsTable() {
    if (!ready) {
    await query(`
        CREATE TABLE IF NOT EXISTS life_projects (
            id UUID PRIMARY KEY,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title VARCHAR(200) NOT NULL,
            description TEXT,
            priority VARCHAR(16) NOT NULL DEFAULT 'media',
            accent_color VARCHAR(24) NOT NULL DEFAULT '#6c8cff',
            start_date DATE,
            due_date DATE,
            tags TEXT DEFAULT '[]',
            archived BOOLEAN NOT NULL DEFAULT false,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await query(`CREATE INDEX IF NOT EXISTS life_projects_user_id_idx ON life_projects(user_id)`);
    await query(`
        CREATE TABLE IF NOT EXISTS life_project_members (
            id UUID PRIMARY KEY,
            project_id UUID NOT NULL REFERENCES life_projects(id) ON DELETE CASCADE,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            role VARCHAR(16) NOT NULL DEFAULT 'editor',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE (project_id, user_id)
        )
    `);
    await query(`CREATE INDEX IF NOT EXISTS life_project_members_project_idx ON life_project_members(project_id)`);
    await query(`CREATE INDEX IF NOT EXISTS life_project_members_user_idx ON life_project_members(user_id)`);
    await query(`
        CREATE TABLE IF NOT EXISTS life_project_tag_catalog (
            id UUID PRIMARY KEY,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            label VARCHAR(48) NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE (user_id, label)
        )
    `);
    await query(
        `CREATE INDEX IF NOT EXISTS life_project_tag_catalog_user_idx ON life_project_tag_catalog(user_id)`
    );
        ready = true;
    }
    await ensureLifeProjectsColumns();
    await ensureLifeTaskProjectColumns();
}