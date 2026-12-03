import { query } from '../db.js';

function envConfigured() {
    return Boolean(process.env.PLUGGY_CLIENT_ID?.trim() && process.env.PLUGGY_CLIENT_SECRET?.trim());
}

export function isPluggyEnvConfigured() {
    return envConfigured();
}

export async function getUserPluggyCredentials(userId) {
    const { rows } = await query(
        `SELECT client_id AS "clientId", client_secret AS "clientSecret"
         FROM user_pluggy_credentials
         WHERE user_id = $1`,
        [userId]
    );
    return rows[0] ?? null;
}

/** Credenciais do usuário têm prioridade sobre variáveis de ambiente. */
export async function resolvePluggyClientCredentials(userId) {
    const user = await getUserPluggyCredentials(userId);
    if (user?.clientId?.trim() && user?.clientSecret?.trim()) {
        return {
            clientId: user.clientId.trim(),
            clientSecret: user.clientSecret.trim(),
            source: 'user'
        };
    }
    if (envConfigured()) {
        return {
            clientId: process.env.PLUGGY_CLIENT_ID.trim(),
            clientSecret: process.env.PLUGGY_CLIENT_SECRET.trim(),
            source: 'env'
        };
    }
    return null;
}

export async function isPluggyConfiguredForUser(userId) {
    return Boolean(await resolvePluggyClientCredentials(userId));
}

export async function upsertUserPluggyCredentials(userId, clientId, clientSecret) {
    const cid = String(clientId ?? '').trim();
    const sec = String(clientSecret ?? '').trim();
    if (!cid || !sec) {
        const err = new Error('Client ID e Client Secret são obrigatórios');
        err.statusCode = 400;
        throw err;
    }
    const uuidOk = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cid);
    if (!uuidOk) {
        const err = new Error('Client ID deve ser um UUID (copie do Dashboard Pluggy)');
        err.statusCode = 400;
        throw err;
    }
    if (sec.startsWith('pluggy_sk_') && sec.length !== 56) {
        const err = new Error(
            'Client Secret pluggy_sk_ incompleto (deve ter 56 caracteres). Cole o secret inteiro do Dashboard.'
        );
        err.statusCode = 400;
        throw err;
    }
    if (sec.length < 16) {
        const err = new Error('Client Secret parece truncado — cole o valor completo do Dashboard.');
        err.statusCode = 400;
        throw err;
    }
    await query(
        `INSERT INTO user_pluggy_credentials (user_id, client_id, client_secret, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (user_id) DO UPDATE SET
            client_id = EXCLUDED.client_id,
            client_secret = EXCLUDED.client_secret,
            updated_at = NOW()`,
        [userId, cid, sec]
    );
}

export async function deleteUserPluggyCredentials(userId) {
    await query(`DELETE FROM user_pluggy_credentials WHERE user_id = $1`, [userId]);
}

export function maskClientSecret(secret) {
    const s = String(secret ?? '');
    if (s.length <= 4) return '••••';
    return `••••${s.slice(-4)}`;
}