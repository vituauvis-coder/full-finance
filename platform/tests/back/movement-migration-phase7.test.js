/**
 * Aplica migrations Fase 7 sobre schema legado (sem revision / idempotência).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(__dirname, '../../..');

async function loadEmbeddedPostgres() {
    try {
        const mod = await import('embedded-postgres');
        return mod.default ?? mod;
    } catch {
        const mod = await import(
            '/tmp/mm-finance-readonly-pg/node_modules/embedded-postgres/dist/index.js'
        );
        return mod.default ?? mod;
    }
}

test('migrations phase7 — revision + idempotência + trigger', async () => {
    const EmbeddedPostgres = await loadEmbeddedPostgres();
    const dataDir = fs.mkdtempSync(path.join('/tmp', 'mm-mig-'));
    const pg = new EmbeddedPostgres({
        databaseDir: dataDir,
        user: 'postgres',
        password: 'postgres',
        port: 55435,
        persistent: false,
        autoRehydrateSymlinks: true
    });
    await pg.initialise();
    await pg.start();
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:55435/postgres';
    const { query, pool } = await import('../../../back/db.js');
    const legacy = fs.readFileSync(path.join(__dirname, 'finance-schema-pre-phase7.sql'), 'utf8');
    await query(legacy);

    try {
        const mig1 = fs.readFileSync(
            path.join(
                REPO,
                'platform/prisma/migrations/20261221130000_movement_revision_idempotency/migration_pg.sql'
            ),
            'utf8'
        );
        const mig2 = fs.readFileSync(
            path.join(
                REPO,
                'platform/prisma/migrations/20261221140000_movement_revision_trigger/migration_pg.sql'
            ),
            'utf8'
        );
        await query(mig1);
        await query(mig2);

        const { rows: gainCols } = await query(
            `SELECT column_name FROM information_schema.columns
             WHERE table_name = 'gains' AND column_name = 'revision'`
        );
        assert.equal(gainCols.length, 1);

        const { rows: idem } = await query(
            `SELECT to_regclass('public.write_idempotency') AS reg`
        );
        assert.ok(idem[0].reg);

        await query(
            `INSERT INTO users (id, email, name, password_hash) VALUES ($1,'m@test','M','x')`,
            ['aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa']
        );
        await query(
            `INSERT INTO accounts (id, user_id, name, type) VALUES ($1,$2,'Conta','conta_corrente')`,
            ['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa']
        );
        const gainId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
        await query(
            `INSERT INTO gains (id, user_id, account_id, category, amount, description, date)
             VALUES ($1,$2,$3,'Extra',10,'test',now())`,
            [gainId, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb']
        );
        await query(`UPDATE gains SET amount = 11 WHERE id = $1`, [gainId]);
        const { rows } = await query(`SELECT revision FROM gains WHERE id = $1`, [gainId]);
        assert.equal(Number(rows[0].revision), 2);
    } finally {
        await pool.end();
        await pg.stop();
    }
});