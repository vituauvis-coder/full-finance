/** `If-Match: "3"` — opcional; ausente mantém compat web (incrementa sem checagem). */
export function parseIfMatchRevision(req) {
    const raw = req.headers['if-match'];
    if (raw == null || String(raw).trim() === '') return null;
    const t = String(raw).trim().replace(/^W\//i, '').replace(/^"|"$/g, '');
    const n = Number(t);
    if (!Number.isFinite(n) || n < 1 || !Number.isInteger(n)) {
        const err = new Error('If-Match inválido');
        err.statusCode = 400;
        throw err;
    }
    return n;
}

export function staleRevisionJson(revision) {
    return {
        code: 'STALE_REVISION',
        serverRevision: revision
    };
}