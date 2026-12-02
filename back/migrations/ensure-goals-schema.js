import { query } from '../db.js';

let ready = false;

/** Tabela + colunas do módulo Metas (idempotente). */
export async function ensureGoalsSchema() {
    if (ready) return;
    await query(`
        CREATE TABLE IF NOT EXISTS goals (
            id UUID PRIMARY KEY,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            name VARCHAR(200) NOT NULL,
            target_amount DOUBLE PRECISION NOT NULL,
            current_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
            goal_type VARCHAR(100) NOT NULL DEFAULT 'outro',
            linked_account_ids TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await query(`CREATE INDEX IF NOT EXISTS goals_user_id_idx ON goals(user_id)`);
    await query(`
        ALTER TABLE goals
            ADD COLUMN IF NOT EXISTS life_category VARCHAR(40) NOT NULL DEFAULT 'pessoal',
            ADD COLUMN IF NOT EXISTS quadrant VARCHAR(40) NOT NULL DEFAULT 'important',
            ADD COLUMN IF NOT EXISTS progress_percent DOUBLE PRECISION NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS status VARCHAR(40) NOT NULL DEFAULT 'em_andamento',
            ADD COLUMN IF NOT EXISTS goal_year INTEGER NOT NULL DEFAULT EXTRACT(YEAR FROM NOW())::INTEGER,
            ADD COLUMN IF NOT EXISTS description TEXT,
            ADD COLUMN IF NOT EXISTS obstacles TEXT DEFAULT '[]',
            ADD COLUMN IF NOT EXISTS tasks TEXT DEFAULT '[]',
            ADD COLUMN IF NOT EXISTS target_deadline DATE,
            ADD COLUMN IF NOT EXISTS quarter VARCHAR(4),
            ADD COLUMN IF NOT EXISTS goal_kind VARCHAR(40) NOT NULL DEFAULT 'fazer_algo',
            ADD COLUMN IF NOT EXISTS goal_icon VARCHAR(48) NOT NULL DEFAULT 'track_changes'
    `);
    ready = true;
}