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
        error: 'Registro alterado em outro lugar; recarregue e tente de novo.',
        code: 'STALE_REVISION',
        serverRevision: revision
    };
}

/** DELETE condicional sem linhas: 412 se revision divergiu, 404 se já sumiu. */
export async function resolveConditionalDeleteMiss(query, table, id, uid, ifMatch) {
    const { rows } = await query(
        `SELECT revision FROM ${table} WHERE id = $1 AND user_id = $2`,
        [id, uid]
    );
    if (!rows[0]) {
        return { status: 404, body: { error: 'Não encontrado' } };
    }
    if (ifMatch != null && Number(rows[0].revision) !== ifMatch) {
        return { status: 412, body: staleRevisionJson(Number(rows[0].revision)) };
    }
    return { status: 404, body: { error: 'Não encontrado' } };
}