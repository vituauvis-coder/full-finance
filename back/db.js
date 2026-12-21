import './load-env.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import dns from 'node:dns';
import pg from 'pg';

const { Pool } = pg;

if (typeof dns.setDefaultResultOrder === 'function') {
    dns.setDefaultResultOrder('ipv4first');
}

let connectionString = process.env.DATABASE_URL;
if (!connectionString) {
    throw new Error(
        'DATABASE_URL não definido: crie um arquivo .env na raiz do repositório com DATABASE_URL=...'
    );
}

/**
 * Alguns ambientes (ex.: Railway) podem falhar com `SELF_SIGNED_CERT_IN_CHAIN` dependendo da combinação
 * pg + pg-connection-string + sslmode. O próprio driver sugere usar `uselibpqcompat=true&sslmode=require`.
 * Fazemos isso automaticamente quando a URL já pede SSL e ainda não ativou compatibilidade.
 */
try {
    const u = new URL(connectionString);
    const sslmode = (u.searchParams.get('sslmode') || '').toLowerCase();
    const wantsSsl = sslmode === 'require' || sslmode === 'prefer' || sslmode === 'verify-ca' || sslmode === 'verify-full';
    const hasCompat = (u.searchParams.get('uselibpqcompat') || '').toLowerCase() === 'true';
    if (wantsSsl && !hasCompat) {
        u.searchParams.set('uselibpqcompat', 'true');
        if (!sslmode) u.searchParams.set('sslmode', 'require');
        connectionString = u.toString();
    }
} catch {
    // Se a URL não for parseável via WHATWG URL, mantemos como veio.
}

function poolSslOption(cs) {
    try {
        const host = new URL(cs).hostname;
        if (host === 'localhost' || host === '127.0.0.1') return false;
    } catch {
        // URL inválida: mantém o SSL exigido pelos ambientes hospedados.
    }
    return { rejectUnauthorized: false };
}

const dbContext = new AsyncLocalStorage();

export const pool = new Pool({
    connectionString,
    ssl: poolSslOption(connectionString)
});

/** Conexão ociosa caiu (Supabase fecha o socket). Sem listener o processo inteiro morre. */
pool.on('error', (err) => {
    console.error('pg pool', err?.message || err);
});

pool.on('connect', (client) => {
    client.on('error', (err) => {
        console.error('pg client', err?.message || err);
    });
});

function activeClient() {
    return dbContext.getStore()?.client ?? null;
}

export function isReadOnlyDbContext() {
    return dbContext.getStore()?.readOnly === true;
}

export async function query(text, params) {
    const store = dbContext.getStore();
    if (store?.client) {
        // Um único client pg não aceita consultas concorrentes.
        const run = store.chain.then(() => store.client.query(text, params));
        store.chain = run.catch(() => {});
        return run;
    }
    return pool.query(text, params);
}

export async function withClient(fn) {
    const existing = activeClient();
    if (existing) return fn(existing);
    const client = await pool.connect();
    try {
        return await fn(client);
    } finally {
        client.release();
    }
}

export async function withTransaction(fn) {
    if (isReadOnlyDbContext()) {
        throw new Error('Transação de escrita bloqueada no modo somente leitura');
    }
    return withClient(async (client) => {
        await client.query('BEGIN');
        try {
            const result = await dbContext.run(
                { client, readOnly: false, chain: Promise.resolve() },
                () => fn(client)
            );
            await client.query('COMMIT');
            return result;
        } catch (e) {
            await client.query('ROLLBACK');
            throw e;
        }
    });
}

/** Todas as `query()` do callback usam a mesma conexão em transação READ ONLY. */
export async function withReadOnlyTransaction(fn) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('SET TRANSACTION READ ONLY');
        const result = await dbContext.run(
            { client, readOnly: true, chain: Promise.resolve() },
            () => fn(client)
        );
        await client.query('COMMIT');
        return result;
    } catch (e) {
        try {
            await client.query('ROLLBACK');
        } catch {
            // A conexão pode já ter sido encerrada pelo erro original.
        }
        throw e;
    } finally {
        client.release();
    }
}
