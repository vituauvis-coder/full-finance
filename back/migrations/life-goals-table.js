import { query } from '../db.js';
import { ensureLifeGoalsMatrixColumns } from './life-goals-matrix-columns.js';

let ready = false;

export async function ensureLifeGoalsTable() {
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
    await ensureLifeGoalsMatrixColumns();
    ready = true;
}