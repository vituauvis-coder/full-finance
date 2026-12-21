/**
 * H-03: sessão agente (token mm_agent_*, ex. Apple) — escrita só em movimentos próprios.
 * Sessão web (cookie) — regras household existentes.
 */
export function isAgentWriteSession(req) {
    return req.session?.authVia === 'agent';
}

/** Despesa: agente não edita/exclui linha de outro membro. */
export function assertAgentOwnExpenseRow(req, expenseUserId, sessionUserId) {
    if (!isAgentWriteSession(req)) return;
    if (String(expenseUserId).trim() !== String(sessionUserId).trim()) {
        const err = new Error('Não encontrado');
        err.statusCode = 404;
        throw err;
    }
}