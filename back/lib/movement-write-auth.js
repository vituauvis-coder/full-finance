import { isOwnMovementsOnlyWriteSession } from './client-write-channel.js';
import { parseIfMatchRevision } from './movement-revision.js';

export { isOwnMovementsOnlyWriteSession, isAppleNativeWriteSession } from './client-write-channel.js';

export function assertAgentOwnExpenseRow(req, expenseUserId, sessionUserId) {
    if (!isOwnMovementsOnlyWriteSession(req)) return;
    if (String(expenseUserId).trim() !== String(sessionUserId).trim()) {
        const err = new Error('Não encontrado');
        err.statusCode = 404;
        throw err;
    }
}

/** MVP Apple: If-Match obrigatório em mutações. */
export function requireIfMatchWhenRestrictedClient(req) {
    if (!isOwnMovementsOnlyWriteSession(req)) return;
    if (parseIfMatchRevision(req) == null) {
        const err = new Error('If-Match (revision) obrigatório para este cliente');
        err.statusCode = 400;
        err.code = 'REVISION_REQUIRED';
        throw err;
    }
}

export function httpError(statusCode, message, code) {
    const err = new Error(message);
    err.statusCode = statusCode;
    if (code) err.code = code;
    return err;
}