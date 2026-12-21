/**
 * Sessão sintética só para testes Node (nunca ativar em produção).
 */
import { applyWriteChannelToSession } from '../../../back/lib/client-write-channel.js';

export function isTestSessionInjectionEnabled() {
    return (
        process.env.NODE_ENV === 'test' &&
        String(process.env.MM_ALLOW_TEST_SESSION ?? '').trim() === '1'
    );
}

export function attachTestSessionMiddleware(app) {
    if (!isTestSessionInjectionEnabled()) {
        throw new Error('attachTestSessionMiddleware exige NODE_ENV=test e MM_ALLOW_TEST_SESSION=1');
    }
    app.use((req, _res, next) => {
        const uid = req.header('x-test-user');
        if (uid) {
            req.session.userId = String(uid).trim();
            applyWriteChannelToSession(req);
        }
        next();
    });
}