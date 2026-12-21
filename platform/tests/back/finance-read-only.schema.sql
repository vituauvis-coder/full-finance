CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
    id UUID PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    currency TEXT NOT NULL DEFAULT 'BRL',
    has_completed_tour BOOLEAN NOT NULL DEFAULT FALSE,
    profile_photo_url TEXT,
    role TEXT NOT NULL DEFAULT 'USER',
    finance_preferences JSONB,
    finance_anchor_month TEXT,
    balance_offset DOUBLE PRECISION NOT NULL DEFAULT 0
);

CREATE TABLE households (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL DEFAULT 'Minha casa',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE household_members (
    household_id UUID NOT NULL REFERENCES households (id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (household_id, user_id)
);

CREATE TABLE accounts (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id),
    household_id UUID REFERENCES households (id),
    holder_user_id UUID REFERENCES users (id),
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    initial_balance DOUBLE PRECISION DEFAULT 0,
    holder_name TEXT,
    plastic_tone TEXT,
    plastic_color TEXT,
    "limit" DOUBLE PRECISION,
    close_day INT,
    due_day INT,
    linked_account_id UUID REFERENCES accounts (id),
    wallet_functions JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_primary_cash BOOLEAN NOT NULL DEFAULT FALSE,
    pluggy_item_id TEXT,
    pluggy_account_id TEXT
);

CREATE TABLE trips (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    household_id UUID REFERENCES households (id),
    title TEXT NOT NULL DEFAULT 'Nova viagem',
    starts_on DATE,
    ends_on DATE,
    status_override TEXT,
    budget_caps JSONB NOT NULL DEFAULT '{}'::jsonb,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE expenses (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id),
    revision BIGINT NOT NULL DEFAULT 1,
    account_id UUID NOT NULL REFERENCES accounts (id),
    category TEXT NOT NULL,
    subcategory TEXT,
    amount DOUBLE PRECISION NOT NULL,
    description TEXT NOT NULL,
    date TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_paid BOOLEAN NOT NULL DEFAULT TRUE,
    is_cofrinho BOOLEAN NOT NULL DEFAULT FALSE,
    installment_count INT,
    cash_out_confirmed_periods TEXT,
    cash_out_paid_on JSONB NOT NULL DEFAULT '{}'::jsonb,
    recurring_monthly BOOLEAN NOT NULL DEFAULT FALSE,
    is_fixed BOOLEAN NOT NULL DEFAULT FALSE,
    recurrence_group_id TEXT,
    split_request_id TEXT,
    reference_only BOOLEAN NOT NULL DEFAULT FALSE,
    trip_id UUID REFERENCES trips (id) ON DELETE SET NULL,
    trip_expense_id VARCHAR(36),
    paid_from_cofrinho BOOLEAN NOT NULL DEFAULT FALSE,
    source TEXT,
    external_ref TEXT
);

CREATE TABLE gains (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id),
    revision BIGINT NOT NULL DEFAULT 1,
    account_id UUID NOT NULL REFERENCES accounts (id),
    category TEXT NOT NULL,
    subcategory TEXT,
    amount DOUBLE PRECISION NOT NULL,
    description TEXT NOT NULL,
    date TIMESTAMPTZ NOT NULL,
    is_paid BOOLEAN NOT NULL DEFAULT TRUE,
    recurrence_group_id TEXT,
    related_expense_id TEXT,
    reference_only BOOLEAN NOT NULL DEFAULT FALSE,
    source TEXT,
    external_ref TEXT,
    receipt_url TEXT
);

CREATE TABLE debts (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id),
    company TEXT NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_closed BOOLEAN NOT NULL DEFAULT FALSE,
    color_key TEXT NOT NULL DEFAULT 'wine',
    initial_amount DOUBLE PRECISION,
    last_offer_discount_percent DOUBLE PRECISION
);

CREATE TABLE debt_updates (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id),
    debt_id UUID NOT NULL REFERENCES debts (id),
    date TIMESTAMPTZ NOT NULL,
    amount DOUBLE PRECISION NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE expense_split_requests (
    id UUID PRIMARY KEY,
    source_expense_id UUID NOT NULL REFERENCES expenses (id),
    requester_user_id UUID NOT NULL REFERENCES users (id),
    recipient_user_id UUID NOT NULL REFERENCES users (id),
    amount DOUBLE PRECISION NOT NULL,
    requester_credit_account_id UUID,
    split_scope TEXT NOT NULL DEFAULT 'FULL_EXPENSE',
    target_installment_index INT,
    target_period_key TEXT,
    is_settled BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'PENDING',
    sender_proof_url TEXT,
    created_gain_id UUID,
    source_installment_count INT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_notifications (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE categories (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id),
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'EXPENSE',
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE subcategories (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id),
    category_id UUID NOT NULL REFERENCES categories (id),
    name TEXT NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cofrinho_buckets (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    color_key TEXT NOT NULL DEFAULT 'violet',
    icon TEXT NOT NULL DEFAULT 'fa-chart-line',
    sort_order INT NOT NULL DEFAULT 0,
    yield_multiplier DOUBLE PRECISION NOT NULL DEFAULT 1,
    subcategory_id UUID REFERENCES subcategories (id),
    kind TEXT NOT NULL DEFAULT 'reserve',
    trip_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cofrinho_applications (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id),
    bucket_id UUID NOT NULL REFERENCES cofrinho_buckets (id),
    reference_month DATE NOT NULL,
    amount DOUBLE PRECISION NOT NULL,
    account_id UUID REFERENCES accounts (id),
    status TEXT NOT NULL DEFAULT 'Concluído',
    source_expense_id UUID,
    allocated_expense_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cofrinho_bucket_goals (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id),
    bucket_id UUID NOT NULL REFERENCES cofrinho_buckets (id),
    year INT NOT NULL,
    target_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    achieved_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    target_deadline DATE,
    status TEXT NOT NULL DEFAULT 'Em andamento',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cofrinho_monthly_balances (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    bucket_id UUID NOT NULL REFERENCES cofrinho_buckets (id) ON DELETE CASCADE,
    account_id UUID REFERENCES accounts (id) ON DELETE SET NULL,
    reference_month DATE NOT NULL,
    principal_amount DOUBLE PRECISION NOT NULL,
    balance_with_yield DOUBLE PRECISION NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE balance_snapshots (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users (id),
    date DATE NOT NULL,
    total_balance DOUBLE PRECISION NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, date)
);

CREATE TABLE write_idempotency (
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

CREATE OR REPLACE FUNCTION bump_finance_movement_revision()
RETURNS TRIGGER AS $$
BEGIN
    NEW.revision := OLD.revision + 1;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER gains_revision_bump
    BEFORE UPDATE ON gains
    FOR EACH ROW
    EXECUTE FUNCTION bump_finance_movement_revision();

CREATE TRIGGER expenses_revision_bump
    BEFORE UPDATE ON expenses
    FOR EACH ROW
    EXECUTE FUNCTION bump_finance_movement_revision();
