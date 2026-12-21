#!/usr/bin/env node
/**
 * Servidor local V0.2 homolog — Postgres embutido + schema sintético + API :3001.
 * Uso: node platform/scripts/homolog-v02-local-server.mjs
 */
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '../..');
const MILLENA = '11111111-1111-1111-1111-111111111111';
const PORT = Number(process.env.HOMOLOG_PORT || 3001);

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

let pg;
let server;

async function main() {
    process.chdir(REPO);
    process.env.NODE_ENV = 'test';
    process.env.MM_ALLOW_TEST_SESSION = '1';
    process.env.MM_SKIP_SERVER_START = '1';

    const EmbeddedPostgres = await loadEmbeddedPostgres();
    const dataDir = fs.mkdtempSync(path.join('/tmp', 'mm-v02-homolog-'));
    pg = new EmbeddedPostgres({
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
    process.env.PORT = String(PORT);

    const testsDir = path.join(REPO, 'platform/tests/back');
    const { query } = await import('../../back/db.js');
    await query(fs.readFileSync(path.join(testsDir, 'finance-read-only.schema.sql'), 'utf8'));
    await query(fs.readFileSync(path.join(testsDir, 'finance-read-only.seed.sql'), 'utf8'));
    const hash = bcrypt.hashSync('SynthTest!123', 10);
    await query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [hash, MILLENA]);

    const db = await import('../../back/db.js');
    const { app } = await import('../../back/index.js');
    const allowedTables = new Set(['gains', 'expenses']);
    app.get('/homolog-only/row', async (req, res) => {
        const table = String(req.query.table ?? '');
        const description = String(req.query.description ?? '');
        if (!allowedTables.has(table) || !description.trim()) {
            return res.status(400).json({ error: 'consulta inválida' });
        }
        const { rows } = await db.query(
            `SELECT id FROM ${table} WHERE description = $1 LIMIT 1`,
            [description]
        );
        res.json({ found: rows.length > 0 });
    });
    server = await new Promise((resolve, reject) => {
        const s = app.listen(PORT, '127.0.0.1', () => resolve(s));
        s.on('error', reject);
    });
    const meta = {
        apiBase: `http://127.0.0.1:${PORT}`,
        databaseUrl: process.env.DATABASE_URL,
        pgPort: 55435
    };
    fs.writeFileSync('/tmp/mm-v02-homolog-meta.json', JSON.stringify(meta, null, 2));
    console.log(`[homolog-v02] API http://127.0.0.1:${PORT} (db 55435)`);
}

async function shutdown() {
    if (server) server.close();
    try {
        const db = await import('../../back/db.js');
        await db.pool.end();
    } catch {
        /* ignore */
    }
    if (pg) await pg.stop();
    process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

main().catch((err) => {
    console.error(err);
    process.exit(1);
});