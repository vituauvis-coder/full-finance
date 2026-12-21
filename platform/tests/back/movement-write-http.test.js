/**
 * Fase 7 — HTTP real contra `back/index.js` (handlers de gains/expenses).
 */
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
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
    process.env.NODE_ENV = 'test';
    process.env.MM_SKIP_SERVER_START = '1';
    process.env.MM_ALLOW_TEST_SESSION = '1';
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
    const hash = bcrypt.hashSync('SynthTest!123', 10);
    await query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [hash, MILLENA]);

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
    delete process.env.MM_ALLOW_TEST_SESSION;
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

test('Apple login real — cookie + canal nativo grava gain próprio', async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            'x-meu-mundo-client': 'meumundo-apple-native'
        },
        body: JSON.stringify({
            email: 'millena.synth@example.test',
            password: 'SynthTest!123'
        })
    });
    assert.equal(loginRes.status, 200, await loginRes.text());
    const rawCookies =
        typeof loginRes.headers.getSetCookie === 'function'
            ? loginRes.headers.getSetCookie()
            : [loginRes.headers.get('set-cookie')].filter(Boolean);
    assert.ok(rawCookies.length > 0);
    const cookieHeader = rawCookies.map((c) => String(c).split(';')[0]).join('; ');
    const key = `apple-login-${crypto.randomUUID()}`;
    const createRes = await fetch(`${baseUrl}/api/gains`, {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            cookie: cookieHeader,
            'x-meu-mundo-client': 'meumundo-apple-native',
            'idempotency-key': key
        },
        body: JSON.stringify({
            description: 'Login Apple',
            amount: 77,
            accountId: ACCT_M,
            category: 'Extra',
            date: { seconds: Math.floor(Date.now() / 1000) },
            isPaid: true
        })
    });
    const createText = await createRes.text();
    assert.ok(createRes.status >= 200 && createRes.status < 300, createText);
    const created = JSON.parse(createText);
    assert.ok(created.id);
    const editRes = await fetch(`${baseUrl}/api/gains/${created.id}`, {
        method: 'PUT',
        headers: {
            'content-type': 'application/json',
            cookie: cookieHeader,
            'x-meu-mundo-client': 'meumundo-apple-native',
            'if-match': String(created.revision)
        },
        body: JSON.stringify({
            description: 'Login Apple editado',
            amount: 78,
            accountId: ACCT_M,
            category: 'Extra',
            date: { seconds: Math.floor(Date.now() / 1000) },
            isPaid: true
        })
    });
    assert.equal(editRes.status, 200, await editRes.text());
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

test('idempotência — falha ao completar não persiste movimento', async () => {
    const { __testSetFailCompleteOnce } = await import('../../../back/lib/write-idempotency.js');
    __testSetFailCompleteOnce(true);
    const key = `fail-${crypto.randomUUID()}`;
    const res = await api('POST', '/api/gains', MILLENA, {
        body: {
            description: 'Rollback idem',
            amount: 7,
            accountId: ACCT_M,
            category: 'Extra',
            date: { seconds: Math.floor(Date.now() / 1000) },
            isPaid: true
        },
        headers: { 'idempotency-key': key }
    });
    assert.equal(res.status, 500);
    const { query } = await import('../../../back/db.js');
    const { rows } = await query(
        `SELECT COUNT(*)::int AS n FROM gains WHERE user_id = $1 AND description = 'Rollback idem'`,
        [MILLENA]
    );
    assert.equal(rows[0].n, 0);
    const { rows: slot } = await query(
        `SELECT state FROM write_idempotency WHERE user_id = $1 AND idempotency_key = $2`,
        [MILLENA, key]
    );
    assert.ok(!slot[0] || slot[0].state !== 'completed');
});

test('DELETE concorrente — 412 ou 404, nunca 500', async () => {
    const created = await api('POST', '/api/gains', MILLENA, {
        body: {
            description: 'Del conc',
            amount: 3,
            accountId: ACCT_M,
            category: 'Extra',
            date: { seconds: Math.floor(Date.now() / 1000) },
            isPaid: true
        }
    });
    assert.ok(created.status >= 200 && created.status < 300);
    const id = created.data.id;
    const rev = created.data.revision;
    const [d1, d2] = await Promise.all([
        api('DELETE', `/api/gains/${id}`, MILLENA, { headers: { 'if-match': String(rev) } }),
        api('DELETE', `/api/gains/${id}`, MILLENA, { headers: { 'if-match': String(rev) } })
    ]);
    const codes = [d1.status, d2.status].sort();
    assert.ok(codes.every((s) => s === 200 || s === 404 || s === 412), JSON.stringify(codes));
    assert.ok(!codes.includes(500));
});

test('V0.2 — CRUD avulso gains e expenses (6 fluxos)', async () => {
    const gainBody = {
        description: 'CRUD gain',
        amount: 20,
        accountId: ACCT_M,
        category: 'Extra',
        date: { seconds: Math.floor(Date.now() / 1000) },
        isPaid: true
    };
    const gCreate = await api('POST', '/api/gains', MILLENA, { body: gainBody });
    assert.ok(gCreate.status >= 200 && gCreate.status < 300);
    const gId = gCreate.data.id;
    const gRev = gCreate.data.revision;
    const gEdit = await api('PUT', `/api/gains/${gId}`, MILLENA, {
        body: { ...gainBody, amount: 21 },
        headers: { 'if-match': String(gRev) }
    });
    assert.equal(gEdit.status, 200);

    const expBody = {
        description: 'CRUD expense',
        amount: 15,
        accountId: ACCT_M,
        category: 'Alimentacao',
        date: { seconds: Math.floor(Date.now() / 1000) },
        isPaid: true,
        installmentCount: 1
    };
    const eCreate = await api('POST', '/api/expenses', MILLENA, { body: expBody });
    assert.ok(eCreate.status >= 200 && eCreate.status < 300);
    const eId = eCreate.data.id;
    const eRev = eCreate.data.revision;
    const eEdit = await api('PUT', `/api/expenses/${eId}`, MILLENA, {
        body: { ...expBody, amount: 16 },
        headers: { 'if-match': String(eRev) }
    });
    assert.equal(eEdit.status, 200);

    const gDel = await api('DELETE', `/api/gains/${gId}`, MILLENA, {
        headers: { 'if-match': String(gEdit.data.revision) }
    });
    assert.equal(gDel.status, 200);
    const eDel = await api('DELETE', `/api/expenses/${eId}`, MILLENA, {
        headers: { 'if-match': String(eEdit.data.revision) }
    });
    assert.equal(eDel.status, 200);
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