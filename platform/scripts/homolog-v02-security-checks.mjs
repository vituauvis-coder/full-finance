#!/usr/bin/env node
/**
 * Checagens HTTP pós-homolog V0.2 (retry, 412, titularidade, indicadores).
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const BASE = process.env.HOMOLOG_API_BASE || 'http://127.0.0.1:3001';
const MILLENA = '11111111-1111-1111-1111-111111111111';
const ALEX = '22222222-2222-2222-2222-222222222222';
const ACCT_M = 'a1111111-1111-1111-1111-111111111111';

function jsonHeaders(uid, extra = {}) {
    return { 'content-type': 'application/json', 'x-test-user': uid, ...extra };
}

async function api(method, path, uid, { body, headers = {} } = {}) {
    const res = await fetch(`${BASE}${path}`, {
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

async function main() {
    const health = await fetch(`${BASE}/api/health`);
    assert.equal(health.status, 200, 'health');

    const key = `homolog-idem-${crypto.randomUUID()}`;
    const body = {
        description: 'Homolog idem',
        amount: 9.99,
        accountId: ACCT_M,
        category: 'Extra',
        date: { seconds: Math.floor(Date.now() / 1000) },
        isPaid: true
    };
    const headers = { 'idempotency-key': key };
    const [a, b] = await Promise.all([
        api('POST', '/api/gains', MILLENA, { body, headers }),
        api('POST', '/api/gains', MILLENA, { body, headers })
    ]);
    assert.ok(a.status >= 200 && a.status < 300);
    assert.equal(b.status, a.status);
    assert.equal(a.data.id, b.data.id, 'retry sem duplicidade');

    await api('DELETE', `/api/gains/${a.data.id}`, MILLENA, {
        headers: { 'if-match': String(a.data.revision) }
    });

    const created = await api('POST', '/api/gains', MILLENA, { body });
    assert.ok(created.status >= 200 && created.status < 300);
    const stale = await api('PUT', `/api/gains/${created.data.id}`, MILLENA, {
        body: { ...body, amount: 10 },
        headers: { 'if-match': String(created.data.revision) }
    });
    assert.equal(stale.status, 200);
    const conflict = await api('PUT', `/api/gains/${created.data.id}`, MILLENA, {
        body: { ...body, amount: 11 },
        headers: { 'if-match': String(created.data.revision) }
    });
    assert.equal(conflict.status, 412, '412 sem sobrescrita');

    const foreign = await api('PUT', `/api/gains/${created.data.id}`, ALEX, {
        body: { ...body, amount: 12 },
        headers: { 'if-match': String(conflict.data?.revision ?? stale.data.revision) }
    });
    assert.ok([403, 404].includes(foreign.status), `titularidade ${foreign.status}`);

    await api('DELETE', `/api/gains/${created.data.id}`, MILLENA, {
        headers: { 'if-match': String(stale.data.revision) }
    });

    const roBefore = await api(
        'GET',
        '/api/finance/presentation/read-only?period=month-12&civilYear=2026',
        MILLENA
    );
    assert.equal(roBefore.status, 200);
    const moneyBefore = roBefore.data?.presentation?.income?.total;

    await api('POST', '/api/gains', MILLENA, {
        body: { ...body, amount: 50, description: 'Indicador homolog' }
    });

    const roAfter = await api(
        'GET',
        '/api/finance/presentation/read-only?period=month-12&civilYear=2026',
        MILLENA
    );
    assert.equal(roAfter.status, 200);
    const moneyAfter = roAfter.data?.presentation?.income?.total;
    assert.notEqual(moneyBefore, moneyAfter, 'indicadores financeiros atualizam');

    const blocked = await api('POST', '/api/expenses', MILLENA, {
        body: {
            description: 'Parcelado bloqueado',
            amount: 30,
            accountId: ACCT_M,
            category: 'Alimentacao',
            date: { seconds: Math.floor(Date.now() / 1000) },
            isPaid: true,
            installmentCount: 3
        },
        headers: {
            'idempotency-key': `mvp-block-${crypto.randomUUID()}`,
            'x-meu-mundo-client': 'meumundo-apple-native'
        }
    });
    assert.equal(blocked.status, 400, 'MVP fora escopo');
    assert.match(String(blocked.data?.error ?? ''), /não suportad/i);

    console.log('[homolog-v02] security checks OK');
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});