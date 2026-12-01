import { query } from '../db.js';

let ready = false;

async function ensureLifeTasksColumns() {
    await query(`
        ALTER TABLE life_tasks
            ADD COLUMN IF NOT EXISTS life_category VARCHAR(32) NOT NULL DEFAULT 'pessoal',
            ADD COLUMN IF NOT EXISTS status VARCHAR(24) NOT NULL DEFAULT 'a_fazer',
            ADD COLUMN IF NOT EXISTS priority VARCHAR(16) NOT NULL DEFAULT 'nenhuma',
            ADD COLUMN IF NOT EXISTS description TEXT,
            ADD COLUMN IF NOT EXISTS subtasks TEXT DEFAULT '[]',
            ADD COLUMN IF NOT EXISTS due_date DATE,
            ADD COLUMN IF NOT EXISTS due_time_start VARCHAR(8),
            ADD COLUMN IF NOT EXISTS due_time_end VARCHAR(8),
            ADD COLUMN IF NOT EXISTS start_date DATE,
            ADD COLUMN IF NOT EXISTS recurrence_rule TEXT,
            ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    `);
}

export async function ensureLifeTasksTable() {
    if (ready) return;
    await query(`
        CREATE TABLE IF NOT EXISTS life_tasks (
            id UUID PRIMARY KEY,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title VARCHAR(200) NOT NULL,
            life_category VARCHAR(32) NOT NULL DEFAULT 'pessoal',
            status VARCHAR(24) NOT NULL DEFAULT 'a_fazer',
            priority VARCHAR(16) NOT NULL DEFAULT 'nenhuma',
            description TEXT,
            subtasks TEXT DEFAULT '[]',
            due_date DATE,
            due_time_start VARCHAR(8),
            due_time_end VARCHAR(8),
            pinned BOOLEAN NOT NULL DEFAULT false,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await ensureLifeTasksColumns();
    await query(`ALTER TABLE life_tasks ALTER COLUMN recurrence_rule TYPE TEXT`);
    await query(`CREATE INDEX IF NOT EXISTS life_tasks_user_id_idx ON life_tasks(user_id)`);
    ready = true;
}