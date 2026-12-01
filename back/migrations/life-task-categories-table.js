import { query } from '../db.js';

let ready = false;

export async function ensureLifeTaskCategoriesTable() {
    if (ready) return;
    await query(`
        CREATE TABLE IF NOT EXISTS life_task_categories (
            id UUID PRIMARY KEY,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            slug VARCHAR(40) NOT NULL,
            label VARCHAR(80) NOT NULL,
            color VARCHAR(16) NOT NULL DEFAULT '#a8a8ad',
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE (user_id, slug)
        )
    `);
    await query(`CREATE INDEX IF NOT EXISTS life_task_categories_user_idx ON life_task_categories(user_id)`);
    await query(`
        ALTER TABLE life_tasks
            ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES life_task_categories(id) ON DELETE SET NULL
    `);
    ready = true;
}