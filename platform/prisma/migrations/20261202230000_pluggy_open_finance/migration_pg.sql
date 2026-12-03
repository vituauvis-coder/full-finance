ALTER TABLE accounts
    ADD COLUMN IF NOT EXISTS pluggy_item_id TEXT,
    ADD COLUMN IF NOT EXISTS pluggy_account_id TEXT;

CREATE INDEX IF NOT EXISTS idx_accounts_pluggy_account_id
    ON accounts (pluggy_account_id)
    WHERE pluggy_account_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS user_pluggy_credentials (
    user_id UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    client_id TEXT NOT NULL,
    client_secret TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);