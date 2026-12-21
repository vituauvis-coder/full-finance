-- Fase 7 — revisão otimista + idempotência POST
ALTER TABLE gains
    ADD COLUMN IF NOT EXISTS revision BIGINT NOT NULL DEFAULT 1;

ALTER TABLE expenses
    ADD COLUMN IF NOT EXISTS revision BIGINT NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS write_idempotency (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    route TEXT NOT NULL,
    idempotency_key TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'completed')),
    status_code INT NOT NULL DEFAULT 0,
    response_body JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT write_idempotency_user_route_key UNIQUE (user_id, route, idempotency_key)
);

ALTER TABLE write_idempotency
    ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'pending';

UPDATE write_idempotency SET state = 'completed' WHERE state IS NULL;

CREATE INDEX IF NOT EXISTS write_idempotency_created_at_idx ON write_idempotency (created_at);