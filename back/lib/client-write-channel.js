/**
 * Canal de escrita confiável emitido pelo servidor na sessão (login).
 * Identificador de cliente público — não é segredo; combina com cookie de sessão.
 */
export const APPLE_NATIVE_CLIENT_ID = 'meumundo-apple-native';

const ALLOWED_CLIENT_IDS = new Set([APPLE_NATIVE_CLIENT_ID]);

export function detectClientIdFromRequest(req) {
    const fromHeader = String(req.headers['x-meu-mundo-client'] ?? '').trim();
    if (ALLOWED_CLIENT_IDS.has(fromHeader)) return fromHeader;
    const ua = String(req.headers['user-agent'] ?? '');
    if (/\bMeuMundoApple\/[\d.]+\b/i.test(ua)) return APPLE_NATIVE_CLIENT_ID;
    return null;
}

/** Define `req.session.writeChannel` após autenticação bem-sucedida. */
export function applyWriteChannelToSession(req) {
    const clientId = detectClientIdFromRequest(req);
    if (clientId === APPLE_NATIVE_CLIENT_ID) {
        req.session.writeChannel = 'apple_native';
        req.session.writePolicy = 'own_movements_only';
    } else {
        delete req.session.writeChannel;
        delete req.session.writePolicy;
    }
}

export function isAppleNativeWriteSession(req) {
    return req.session?.writePolicy === 'own_movements_only';
}

export function isAgentWriteSession(req) {
    return req.session?.authVia === 'agent';
}

/** H-03: Apple (cookie canal) ou token agente — escrita só movimentos próprios. */
export function isOwnMovementsOnlyWriteSession(req) {
    return isAppleNativeWriteSession(req) || isAgentWriteSession(req);
}