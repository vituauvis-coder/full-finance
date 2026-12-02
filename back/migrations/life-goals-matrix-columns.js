import { query } from '../db.js';

let ready = false;

export async function ensureLifeGoalsMatrixColumns() {
    if (ready) return;
    await query(`
        ALTER TABLE goals
            ADD COLUMN IF NOT EXISTS life_category VARCHAR(40) NOT NULL DEFAULT 'pessoal',
            ADD COLUMN IF NOT EXISTS quadrant VARCHAR(40) NOT NULL DEFAULT 'important',
            ADD COLUMN IF NOT EXISTS progress_percent DOUBLE PRECISION NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS status VARCHAR(40) NOT NULL DEFAULT 'em_andamento',
            ADD COLUMN IF NOT EXISTS goal_year INTEGER NOT NULL DEFAULT EXTRACT(YEAR FROM NOW())::INTEGER
    `);
    ready = true;
}