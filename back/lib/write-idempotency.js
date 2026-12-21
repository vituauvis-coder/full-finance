import crypto from 'node:crypto';
import { query } from '../db.js';

const POLL_MS = 40;
const POLL_MAX = 150;

function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

function hashRequest(body) {
    const json = JSON.stringify(body ?? {});
    return crypto.createHash('sha256').update(json, 'utf8').digest('hex');
}

export function readIdempotencyKey(req) {
    const k = req.headers['idempotency-key'] ?? req.headers['x-idempotency-key'];
    const t = String(k ?? '').trim();
    return t.length >= 8 && t.length <= 128 ? t : null;
}

async function purgeExpiredIdempotency() {
    await query(`DELETE FROM write_idempotency WHERE created_at < now() - interval '24 hours'`);
}

/**
 * Reserva atômica da chave. Retorna replay imediato ou lock de trabalho (`worker`).
 */
export async function acquireIdempotencySlot(uid, routeLabel, key, requestHash) {
    await purgeExpiredIdempotency();

    const inserted = await query(
        `INSERT INTO write_idempotency (
            user_id, route, idempotency_key, request_hash, state, status_code, response_body
         ) VALUES ($1,$2,$3,$4,'pending',0,'{}'::jsonb)
         ON CONFLICT (user_id, route, idempotency_key) DO NOTHING
         RETURNING id`,
        [uid, routeLabel, key, requestHash]
    );
    if (inserted.rows[0]) {
        return { kind: 'worker', id: inserted.rows[0].id };
    }

    for (let i = 0; i < POLL_MAX; i += 1) {
        const { rows } = await query(
            `SELECT request_hash AS "requestHash", state,
                    status_code AS "statusCode", response_body AS "responseBody"
             FROM write_idempotency
             WHERE user_id = $1 AND route = $2 AND idempotency_key = $3`,
            [uid, routeLabel, key]
        );
        const row = rows[0];
        if (!row) {
            const retry = await query(
                `INSERT INTO write_idempotency (
                    user_id, route, idempotency_key, request_hash, state, status_code, response_body
                 ) VALUES ($1,$2,$3,$4,'pending',0,'{}'::jsonb)
                 ON CONFLICT (user_id, route, idempotency_key) DO NOTHING
                 RETURNING id`,
                [uid, routeLabel, key, requestHash]
            );
            if (retry.rows[0]) return { kind: 'worker', id: retry.rows[0].id };
            await sleep(POLL_MS);
            continue;
        }
        if (row.requestHash !== requestHash) {
            const err = new Error('Idempotency-Key já usada com payload diferente');
            err.statusCode = 409;
            err.code = 'IDEMPOTENCY_KEY_REUSED';
            throw err;
        }
        if (row.state === 'completed') {
            return {
                kind: 'replay',
                statusCode: row.statusCode,
                responseBody: row.responseBody
            };
        }
        await sleep(POLL_MS);
    }

    const err = new Error('Idempotency em andamento; tente novamente');
    err.statusCode = 503;
    err.code = 'IDEMPOTENCY_IN_PROGRESS';
    throw err;
}

export async function completeIdempotencySlot(uid, routeLabel, key, statusCode, responseBody) {
    if (statusCode < 200 || statusCode >= 300) {
        await releaseIdempotencySlot(uid, routeLabel, key);
        return;
    }
    await query(
        `UPDATE write_idempotency
         SET state = 'completed', status_code = $4, response_body = $5::jsonb
         WHERE user_id = $1 AND route = $2 AND idempotency_key = $3 AND state = 'pending'`,
        [uid, routeLabel, key, statusCode, JSON.stringify(responseBody ?? {})]
    );
}

export async function releaseIdempotencySlot(uid, routeLabel, key) {
    await query(
        `DELETE FROM write_idempotency
         WHERE user_id = $1 AND route = $2 AND idempotency_key = $3 AND state = 'pending'`,
        [uid, routeLabel, key]
    );
}

export function withWriteIdempotency(routeLabel) {
    return async function writeIdempotencyMiddleware(req, res, next) {
        const uid = req.session?.userId;
        const key = readIdempotencyKey(req);
        if (!uid || !key) return next();

        const requestHash = hashRequest(req.body);
        try {
            const slot = await acquireIdempotencySlot(uid, routeLabel, key, requestHash);
            if (slot.kind === 'replay') {
                return res.status(slot.statusCode).json(slot.responseBody);
            }
            req._idempotency = { routeLabel, key, requestHash };
        } catch (e) {
            const code = e.statusCode || 500;
            return res.status(code).json({
                error: e.message || 'Idempotency',
                ...(e.code ? { code: e.code } : {})
            });
        }

        const originalJson = res.json.bind(res);
        const originalStatus = res.status.bind(res);
        let statusCode = 200;
        res.status = (code) => {
            statusCode = code;
            return originalStatus(code);
        };
        res.json = (body) => {
            const meta = req._idempotency;
            void (async () => {
                try {
                    if (!meta) return;
                    if (statusCode >= 200 && statusCode < 300) {
                        await completeIdempotencySlot(uid, meta.routeLabel, meta.key, statusCode, body);
                    } else {
                        await releaseIdempotencySlot(uid, meta.routeLabel, meta.key);
                    }
                } catch (e) {
                    console.error('write_idempotency finalize', e);
                }
            })();
            return originalJson(body);
        };

        next();
    };
}