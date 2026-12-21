import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import express from 'express';
import session from 'express-session';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const USER = '11111111-1111-1111-1111-111111111111';

let pg;
let query;
let parseIfMatchRevision;
let staleRevisionJson;
let assertAgentOwnExpenseRow;
let withWriteIdempotency;
let persistMovementWithIdempotency;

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

test.before(async () => {
    const EmbeddedPostgres = await loadEmbeddedPostgres();
    const dataDir = fs.mkdtempSync(path.join('/tmp', 'mm-finance-w7-'));
    pg = new EmbeddedPostgres({
        databaseDir: dataDir,
        user: 'postgres',
        password: 'postgres',
        port: 55433,
        persistent: false,
        autoRehydrateSymlinks: true
    });
    await pg.initialise();
    await pg.start();
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:55433/postgres';

    ({ parseIfMatchRevision, staleRevisionJson } = await import(
        '../../../back/lib/movement-revision.js'
    ));
    ({ assertAgentOwnExpenseRow } = await import('../../../back/lib/movement-write-auth.js'));
    ({ withWriteIdempotency, persistMovementWithIdempotency } = await import(
        '../../../back/lib/write-idempotency.js'
    ));
    ({ query } = await import('../../../back/db.js'));

    const schema = fs.readFileSync(path.join(__dirname, 'finance-read-only.schema.sql'), 'utf8');
    const seed = fs.readFileSync(path.join(__dirname, 'finance-read-only.seed.sql'), 'utf8');
    await query(schema);
    await query(seed);
});

test.after(async () => {
    try {
        const db = await import('../../../back/db.js');
        await db.pool.end();
    } catch {
        /* ignore */
    }
    if (pg) await pg.stop();
});

test('parseIfMatchRevision aceita inteiro e rejeita lixo', () => {
    assert.equal(parseIfMatchRevision({ headers: { 'if-match': '"2"' } }), 2);
    assert.throws(() => parseIfMatchRevision({ headers: { 'if-match': 'x' } }));
});

test('UPDATE gain com revision incorreta não altera linha (412 path)', async () => {
    const gainId = crypto.randomUUID();
    const acct = 'a1111111-1111-1111-1111-111111111111';
    await query(
        `INSERT INTO gains (id, user_id, account_id, category, amount, description, date, revision)
         VALUES ($1,$2,$3,'Teste',10,'x', now(), 1)`,
        [gainId, USER, acct]
    );
    const bad = await query(
        `UPDATE gains SET amount = 99, revision = revision + 1
         WHERE id = $1 AND user_id = $2 AND ($3::bigint IS NULL OR revision = $3)
         RETURNING revision`,
        [gainId, USER, 42]
    );
    assert.equal(bad.rows.length, 0);
    const ok = await query(
        `UPDATE gains SET amount = 20, revision = revision + 1
         WHERE id = $1 AND user_id = $2 AND ($3::bigint IS NULL OR revision = $3)
         RETURNING revision`,
        [gainId, USER, 1]
    );
    assert.equal(ok.rows[0].revision, '2');
    assert.deepEqual(staleRevisionJson(2).code, 'STALE_REVISION');
});

test('PUT sem If-Match incrementa revision (compat web)', async () => {
    const gainId = crypto.randomUUID();
    const acct = 'a1111111-1111-1111-1111-111111111111';
    await query(
        `INSERT INTO gains (id, user_id, account_id, category, amount, description, date, revision)
         VALUES ($1,$2,$3,'Teste',5,'y', now(), 1)`,
        [gainId, USER, acct]
    );
    const res = await query(
        `UPDATE gains SET amount = 6, revision = revision + 1
         WHERE id = $1 AND user_id = $2 AND ($3::bigint IS NULL OR revision = $3)
         RETURNING revision`,
        [gainId, USER, null]
    );
    assert.equal(Number(res.rows[0].revision), 2);
});

test('agent não pode editar despesa de outro user_id', () => {
    const req = { session: { authVia: 'agent', userId: USER } };
    assert.throws(() => assertAgentOwnExpenseRow(req, '22222222-2222-2222-2222-222222222222', USER));
    assert.doesNotThrow(() => assertAgentOwnExpenseRow(req, USER, USER));
});

test('idempotency replay e conflito de payload', async () => {
    const app = express();
    app.use(express.json());
    app.use(
        session({
            secret: 'phase7-test',
            resave: false,
            saveUninitialized: false
        })
    );
    app.use((req, _res, next) => {
        req.session.userId = USER;
        next();
    });
    app.post('/api/gains', withWriteIdempotency('POST /api/gains'), async (req, res) => {
        const payload = { id: 'fixed-id' };
        const body = await persistMovementWithIdempotency(req, 201, async () => payload);
        res.status(201).json(body);
    });
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const { port } = server.address();
    const key = 'idem-test-key-001';
    const body = { amount: 10, category: 'Salário' };
    const url = `http://127.0.0.1:${port}/api/gains`;
    const headers = {
        'content-type': 'application/json',
        'idempotency-key': key
    };
    const r1 = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    const r2 = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    assert.equal(r1.status, 201);
    assert.equal(r2.status, 201);
    assert.deepEqual(await r1.json(), await r2.json());
    const r3 = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...body, amount: 11 })
    });
    assert.equal(r3.status, 409);
    server.close();
});