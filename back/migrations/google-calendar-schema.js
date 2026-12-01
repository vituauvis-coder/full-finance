import { query } from '../db.js';

let ready = false;

export async function ensureGoogleCalendarSchema() {
    if (ready) return;
    await query(`
        CREATE TABLE IF NOT EXISTS user_google_calendar (
            user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            refresh_token TEXT NOT NULL,
            access_token TEXT,
            token_expiry TIMESTAMPTZ,
            target_calendar_id TEXT,
            granted_calendar_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
            connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await query(`
        CREATE TABLE IF NOT EXISTS google_calendar_event_links (
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            source_type VARCHAR(32) NOT NULL,
            source_id TEXT NOT NULL,
            calendar_id TEXT NOT NULL,
            google_event_id TEXT NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (user_id, source_type, source_id)
        )
    `);
    await query(`
        CREATE INDEX IF NOT EXISTS google_calendar_event_links_event_idx
            ON google_calendar_event_links(user_id, calendar_id, google_event_id)
    `);
    await query(`
        CREATE TABLE IF NOT EXISTS google_calendar_imported_events (
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            calendar_id TEXT NOT NULL,
            google_event_id TEXT NOT NULL,
            calendar_summary TEXT,
            title TEXT NOT NULL,
            starts_at TIMESTAMPTZ NOT NULL,
            ends_at TIMESTAMPTZ NOT NULL,
            all_day BOOLEAN NOT NULL DEFAULT false,
            linked_source_type VARCHAR(32),
            linked_source_id TEXT,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (user_id, calendar_id, google_event_id)
        )
    `);
    await query(`
        CREATE INDEX IF NOT EXISTS google_calendar_imported_events_user_starts_idx
            ON google_calendar_imported_events(user_id, starts_at)
    `);
    await query(`
        ALTER TABLE google_calendar_imported_events
            ADD COLUMN IF NOT EXISTS meeting_lock BOOLEAN NOT NULL DEFAULT false
    `);
    await query(`
        ALTER TABLE google_calendar_imported_events
            ADD COLUMN IF NOT EXISTS agenda_kind VARCHAR(24) NOT NULL DEFAULT 'google_event'
    `);
    await query(`
        ALTER TABLE user_google_calendar
            ADD COLUMN IF NOT EXISTS calendar_area_map JSONB NOT NULL DEFAULT '{}'::jsonb
    `);
    await query(`
        ALTER TABLE user_google_calendar
            ADD COLUMN IF NOT EXISTS export_by_category BOOLEAN NOT NULL DEFAULT false
    `);
    await query(`
        ALTER TABLE user_google_calendar
            ADD COLUMN IF NOT EXISTS category_export_calendars JSONB NOT NULL DEFAULT '{}'::jsonb
    `);
    await query(`
        ALTER TABLE user_google_calendar
            ADD COLUMN IF NOT EXISTS calendar_kind_map JSONB NOT NULL DEFAULT '{}'::jsonb
    `);
    await query(`
        CREATE TABLE IF NOT EXISTS google_calendar_event_area_overrides (
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            calendar_id TEXT NOT NULL,
            google_event_id TEXT NOT NULL,
            category_id UUID REFERENCES life_task_categories(id) ON DELETE CASCADE,
            priority VARCHAR(16),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (user_id, calendar_id, google_event_id)
        )
    `);
    await query(`
        ALTER TABLE google_calendar_event_area_overrides
            ADD COLUMN IF NOT EXISTS priority VARCHAR(16)
    `);
    await query(`
        CREATE TABLE IF NOT EXISTS google_calendar_event_kind_overrides (
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            calendar_id TEXT NOT NULL,
            google_event_id TEXT NOT NULL,
            agenda_kind VARCHAR(24) NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (user_id, calendar_id, google_event_id)
        )
    `);
    ready = true;
}