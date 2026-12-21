import crypto from 'node:crypto';
import { query } from '../db.js';

const TTL_MS = 24 * 60 * 60 * 1000;

function hashRequest(body) {
    const json = JSON.stringify(body ?? {});
    return crypto.createHash('sha256').update(json, 'utf8').digest('hex');
}

function readIdempotencyKey(req) {
    const k = req.headers['idempotency-key'] ?? req.headers['x-idempotency-key'];
    const t = String(k ?? '').trim();
    return t.length >= 8 && t.length <= 128 ? t : null;
}

export function withWriteIdempotency(routeLabel) {
    return async function writeIdempotencyMiddleware(req, res, next) {
        const uid = req.session?.userId;
        const key = readIdempotencyKey(req);
        if (!uid || !key) return next();

        const requestHash = hashRequest(req.body);
        const { rows } = await query(
            `SELECT request_hash AS "requestHash", status_code AS "statusCode", response_body AS "responseBody", created_at AS "createdAt"
             FROM write_idempotency
             WHERE user_id = $1 AND route = $2 AND idempotency_key = $3`,
            [uid, routeLabel, key]
        );
        const existing = rows[0];
        if (existing) {
            if (existing.requestHash !== requestHash) {
                return res.status(409).json({
                    code: 'IDEMPOTENCY_KEY_REUSED',
                    error: 'Idempotency-Key já usada com payload diferente'
                });
            }
            return res.status(existing.statusCode).json(existing.responseBody);
        }

        const originalJson = res.json.bind(res);
        res.json = (body) => {
            const status = res.statusCode || 200;
            query(
                `INSERT INTO write_idempotency (user_id, route, idempotency_key, request_hash, status_code, response_body)
                 VALUES ($1,$2,$3,$4,$5,$6::jsonb)
                 ON CONFLICT (user_id, route, idempotency_key) DO NOTHING`,
                [uid, routeLabel, key, requestHash, status, JSON.stringify(body ?? {})]
            ).catch((e) => console.error('write_idempotency persist', e));
            query(
                `DELETE FROM write_idempotency WHERE created_at < now() - interval '24 hours'`
            ).catch(() => {});
            return originalJson(body);
        };
        next();
    };
}