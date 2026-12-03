import { query } from '../db.js';

let ready = false;

/** Vínculo opcional conta meu-mundo ↔ conta Pluggy (só quem tem colunas preenchidas vê sync). */
export async function ensurePluggyOpenFinance() {
    if (ready) return;

    await query(`
        ALTER TABLE accounts
            ADD COLUMN IF NOT EXISTS pluggy_item_id TEXT,
            ADD COLUMN IF NOT EXISTS pluggy_account_id TEXT
    `);
    await query(`
        CREATE INDEX IF NOT EXISTS idx_accounts_pluggy_account_id
            ON accounts (pluggy_account_id)
            WHERE pluggy_account_id IS NOT NULL
    `);

    await query(`
        CREATE TABLE IF NOT EXISTS user_pluggy_credentials (
            user_id UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
            client_id TEXT NOT NULL,
            client_secret TEXT NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    ready = true;
}