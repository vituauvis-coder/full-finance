/**
 * Fase 7 — HTTP real contra `back/index.js` (handlers de gains/expenses).
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MILLENA = '11111111-1111-1111-1111-111111111111';
const ALEX = '22222222-2222-2222-2222-222222222222';
const ACCT_M = 'a1111111-1111-1111-1111-111111111111';
const ACCT_A = 'a2222222-2222-2222-2222-222222222222';

let pg;
let app;
let server;
let baseUrl;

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

function jsonHeaders(uid, extra = {}) {
    return {
        'content-type': 'application/json',
        'x-test-user': uid,
        ...extra
    };
}

async function api(method, path, uid, { body, headers = {} } = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: jsonHeaders(uid, headers),
        body: body != null ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let data = null;
    try {
        data = text ? JSON.parse(text) : null;
    } catch {
        data = text;
    }
    return { status: res.status, data };
}

test.before(async () => {
    process.env.MM_SKIP_SERVER_START = '1';
    process.env.MM_TEST_SESSION = '1';
    const EmbeddedPostgres = await loadEmbeddedPostgres();
    const dataDir = fs.mkdtempSync(path.join('/tmp', 'mm-finance-http-'));
    pg = new EmbeddedPostgres({
        databaseDir: dataDir,
        user: 'postgres',
        password: 'postgres',
        port: 55434,
        persistent: false,
        autoRehydrateSymlinks: true
    });
    await pg.initialise();
    await pg.start();
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:55434/postgres';

    const { query } = await import('../../../back/db.js');
    const schema = fs.readFileSync(path.join(__dirname, 'finance-read-only.schema.sql'), 'utf8');
    const seed = fs.readFileSync(path.join(__dirname, 'finance-read-only.seed.sql'), 'utf8');
    await query(schema);
    await query(seed);

    ({ app } = await import('../../../back/index.js'));
    server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
    if (server) server.close();
    try {
        const db = await import('../../../back/db.js');
        await db.pool.end();
    } catch {
        /* ignore */
    }
    if (pg) await pg.stop();
    delete process.env.MM_SKIP_SERVER_START;
    delete process.env.MM_TEST_SESSION;
});

test('POST idempotente — concorrência retorna um movimento', async () => {
    const key = `idem-${crypto.randomUUID()}`;
    const body = {
        description: 'Entrada idem',
        amount: 42,
        accountId: ACCT_M,
        category: 'Salário',
        date: { seconds: Math.floor(new Date('2026-12-10T12:00:00').getTime() / 1000) },
        isPaid: true
    };
    const headers = { 'idempotency-key': key };
    const [a, b] = await Promise.all([
        api('POST', '/api/gains', MILLENA, { body, headers }),
        api('POST', '/api/gains', MILLENA, { body, headers })
    ]);
    assert.ok(a.status >= 200 && a.status < 300, JSON.stringify(a.data));
    assert.equal(b.status, a.status);
    assert.equal(a.data.id, b.data.id);
    const { query } = await import('../../../back/db.js');
    const { rows } = await query(
        `SELECT COUNT(*)::int AS n FROM gains WHERE user_id = $1 AND amount = 42 AND description = 'Entrada idem'`,
        [MILLENA]
    );
    assert.equal(rows[0].n, 1);
});

test('PUT concorrente — um 200 e um 412', async () => {
    const created = await api('POST', '/api/gains', MILLENA, {
        body: {
            description: 'Concorrência',
            amount: 10,
            accountId: ACCT_M,
            category: 'Extra',
            date: { seconds: Math.floor(Date.now() / 1000) },
            isPaid: true
        }
    });
    assert.ok(created.status >= 200 && created.status < 300);
    const id = created.data.id;
    const rev = created.data.revision;
    const payload = {
        description: 'Concorrência',
        amount: 11,
        accountId: ACCT_M,
        category: 'Extra',
        date: { seconds: Math.floor(Date.now() / 1000) },
        isPaid: true
    };
    const [u1, u2] = await Promise.all([
        api('PUT', `/api/gains/${id}`, MILLENA, {
            body: payload,
            headers: { 'if-match': String(rev) }
        }),
        api('PUT', `/api/gains/${id}`, MILLENA, {
            body: { ...payload, amount: 12 },
            headers: { 'if-match': String(rev) }
        })
    ]);
    const statuses = [u1.status, u2.status].sort();
    assert.deepEqual(statuses, [200, 412]);
});

test('Apple channel — exige If-Match e bloqueia edição alheia', async () => {
    const { rows } = await (
        await import('../../../back/db.js')
    ).query(
        `INSERT INTO expenses (id, user_id, account_id, category, amount, description, date, revision)
         VALUES ($1,$2,$3,'Mercado',50,'household',$4,1)
         RETURNING id, revision`,
        [crypto.randomUUID(), ALEX, ACCT_A, new Date('2026-12-05')]
    );
    const expId = rows[0].id;
    const noMatch = await api('PUT', `/api/expenses/${expId}`, MILLENA, {
        body: {
            description: 'hack',
            amount: 1,
            accountId: ACCT_M,
            category: 'Mercado',
            date: { seconds: 0 },
            isPaid: true
        },
        headers: { 'x-meu-mundo-client': 'meumundo-apple-native' }
    });
    assert.equal(noMatch.status, 400);
    const wrongOwner = await api('PUT', `/api/expenses/${expId}`, MILLENA, {
        body: {
            description: 'hack',
            amount: 1,
            accountId: ACCT_A,
            category: 'Mercado',
            date: { seconds: 0 },
            isPaid: true
        },
        headers: {
            'x-meu-mundo-client': 'meumundo-apple-native',
            'if-match': '1'
        }
    });
    assert.equal(wrongOwner.status, 404);
});

test('bundle read-only regression após migration', async () => {
    const ro = await api(
        'GET',
        '/api/finance/presentation/read-only?period=month-12&civilYear=2026',
        MILLENA
    );
    assert.equal(ro.status, 200);
    assert.equal(ro.data.presentation.meta.version, 2);
});