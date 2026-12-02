import { query } from '../db.js';

let ready = false;

export async function ensureLifeGoalsDetailColumns() {
    if (ready) return;
    await query(`
        ALTER TABLE goals
            ADD COLUMN IF NOT EXISTS description TEXT,
            ADD COLUMN IF NOT EXISTS obstacles TEXT DEFAULT '[]',
            ADD COLUMN IF NOT EXISTS tasks TEXT DEFAULT '[]',
            ADD COLUMN IF NOT EXISTS target_deadline DATE,
            ADD COLUMN IF NOT EXISTS quarter VARCHAR(4),
            ADD COLUMN IF NOT EXISTS goal_kind VARCHAR(40) NOT NULL DEFAULT 'fazer_algo'
    `);
    ready = true;
}