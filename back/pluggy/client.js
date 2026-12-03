import {
    isPluggyConfiguredForUser,
    resolvePluggyClientCredentials
} from './credentials.js';

const API_BASE = 'https://api.pluggy.ai';

/** @type {Map<string, { apiKey: string, expiresAt: number }>} */
const keyCacheByUser = new Map();

export function clearPluggyApiKeyCache(userId) {
    if (userId != null) keyCacheByUser.delete(String(userId));
    else keyCacheByUser.clear();
}

export async function isPluggyClientConfigured(userId) {
    if (userId != null) return isPluggyConfiguredForUser(userId);
    const { isPluggyEnvConfigured } = await import('./credentials.js');
    return isPluggyEnvConfigured();
}

async function fetchJson(url, options = {}) {
    const res = await fetch(url, options);
    const text = await res.text();
    let body = null;
    try {
        body = text ? JSON.parse(text) : null;
    } catch {
        body = { message: text };
    }
    if (!res.ok) {
        const codeDesc = String(body?.codeDescription ?? '');
        let msg = body?.message || codeDesc || `Pluggy HTTP ${res.status}`;
        if (codeDesc === 'CLIENT_KEYS_UNAUTHORIZED') {
            msg =
                'Client ID e Client Secret não conferem. Confira o par na aplicação do Dashboard Pluggy ou gere um novo secret.';
        } else if (codeDesc === 'CLIENT_SECRET_EXPIRED') {
            msg = 'Client Secret expirado — gere um novo no Dashboard Pluggy.';
        }
        const err = new Error(msg);
        err.statusCode = res.status;
        throw err;
    }
    return body;
}

export async function getPluggyApiKey(userId) {
    const creds = await resolvePluggyClientCredentials(userId);
    if (!creds) {
        throw new Error(
            'Pluggy não configurado — adicione Client ID e Secret no Perfil › Open Finance'
        );
    }
    const cacheKey = String(userId);
    const now = Date.now();
    const cached = keyCacheByUser.get(cacheKey);
    if (cached?.apiKey && now < cached.expiresAt - 60_000) {
        return cached.apiKey;
    }
    const body = await fetchJson(`${API_BASE}/auth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            clientId: creds.clientId,
            clientSecret: creds.clientSecret
        })
    });
    const apiKey = String(body?.apiKey ?? '').trim();
    if (!apiKey) throw new Error('Pluggy não retornou apiKey');
    keyCacheByUser.set(cacheKey, { apiKey, expiresAt: now + 7_100_000 });
    return apiKey;
}

/** Valida credenciais (salvas ou enviadas no body) sem persistir. */
export async function testPluggyCredentials(clientId, clientSecret) {
    const cid = String(clientId ?? '').trim();
    const sec = String(clientSecret ?? '').trim();
    if (!cid || !sec) {
        const err = new Error('Client ID e Client Secret são obrigatórios');
        err.statusCode = 400;
        throw err;
    }
    const body = await fetchJson(`${API_BASE}/auth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: cid, clientSecret: sec })
    });
    return Boolean(String(body?.apiKey ?? '').trim());
}

/**
 * @param {string} pluggyAccountId
 * @param {{ dateFrom: string, dateTo: string }} range ISO dates YYYY-MM-DD
 */
export async function listPluggyAccountsForItem(userId, itemId) {
    const apiKey = await getPluggyApiKey(userId);
    const item = String(itemId ?? '').trim();
    if (!item) {
        const err = new Error('Item ID obrigatório');
        err.statusCode = 400;
        throw err;
    }
    const data = await fetchJson(`${API_BASE}/accounts?itemId=${encodeURIComponent(item)}`, {
        headers: { 'X-API-KEY': apiKey }
    });
    if (Array.isArray(data?.results)) return data.results;
    if (Array.isArray(data)) return data;
    return [];
}

export async function listPluggyTransactionsForMonth(userId, pluggyAccountId, range) {
    const apiKey = await getPluggyApiKey(userId);
    const out = [];
    let nextQuery = `?accountId=${encodeURIComponent(pluggyAccountId)}&dateFrom=${encodeURIComponent(range.dateFrom)}&dateTo=${encodeURIComponent(range.dateTo)}`;

    for (let page = 0; page < 200; page++) {
        const data = await fetchJson(`${API_BASE}/v2/transactions${nextQuery}`, {
            headers: { 'X-API-KEY': apiKey }
        });
        const batch = Array.isArray(data?.results) ? data.results : [];
        out.push(...batch);
        if (!data?.next) break;
        const q = String(data.next).startsWith('?') ? data.next : `?${data.next}`;
        nextQuery = q;
    }
    return out;
}