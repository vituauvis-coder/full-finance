import { requireAuth } from '../middleware/auth.js';
import {
    listOpenFinanceAccountsForUser,
    syncPluggyExpensesForMonth
} from '../pluggy/sync-expenses.js';
import { clearPluggyApiKeyCache, isPluggyClientConfigured, testPluggyCredentials } from '../pluggy/client.js';
import {
    deleteUserPluggyCredentials,
    getUserPluggyCredentials,
    isPluggyEnvConfigured,
    maskClientSecret,
    resolvePluggyClientCredentials,
    upsertUserPluggyCredentials
} from '../pluggy/credentials.js';
import {
    clearAccountPluggyLink,
    listLinkableAccountsForUser,
    setAccountPluggyLink
} from '../pluggy/account-link.js';
import { autoLinkPluggyItemToLocalAccounts } from '../pluggy/auto-link.js';
import { listPluggyAccountsForItem } from '../pluggy/client.js';
import { suggestPluggyAccountLinks } from '../../motor/dinheiro/pluggy-account-match.js';

function parseMonthIndex(raw) {
    const n = parseInt(String(raw ?? ''), 10);
    if (!Number.isFinite(n) || n < 0 || n > 11) return null;
    return n;
}

function parseYear(raw) {
    const n = parseInt(String(raw ?? ''), 10);
    if (!Number.isFinite(n) || n < 1970 || n > 2100) return null;
    return n;
}

export function registerOpenFinanceRoutes(app) {
    app.get('/api/open-finance/status', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const configured = await isPluggyClientConfigured(uid);
            const links = configured ? await listOpenFinanceAccountsForUser(uid) : [];
            res.json({
                serverReady: configured,
                canSync: configured && links.length > 0,
                linkedAccounts: links.map((a) => ({
                    id: a.id,
                    name: a.name
                }))
            });
        } catch (e) {
            console.error('GET /api/open-finance/status', e);
            res.status(500).json({ error: e.message || 'Erro ao consultar Open Finance' });
        }
    });

    app.get('/api/open-finance/settings', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const saved = await getUserPluggyCredentials(uid);
            const resolved = await resolvePluggyClientCredentials(uid);
            const linkable = await listLinkableAccountsForUser(uid);
            res.json({
                credentials: {
                    hasUserCredentials: Boolean(saved),
                    hasEnvFallback: isPluggyEnvConfigured(),
                    activeSource: resolved?.source ?? null,
                    clientId: saved?.clientId ?? resolved?.clientId ?? null,
                    clientSecretMask: saved?.clientSecret
                        ? maskClientSecret(saved.clientSecret)
                        : resolved?.source === 'env'
                          ? '(variável de ambiente)'
                          : null
                },
                linkableAccounts: linkable.map((a) => ({
                    id: a.id,
                    name: a.name,
                    type: a.type,
                    pluggyItemId: a.pluggyItemId ?? null,
                    pluggyAccountId: a.pluggyAccountId ?? null,
                    linked: Boolean(a.pluggyItemId && a.pluggyAccountId)
                }))
            });
        } catch (e) {
            console.error('GET /api/open-finance/settings', e);
            res.status(500).json({ error: e.message || 'Erro ao carregar configurações' });
        }
    });

    app.put('/api/open-finance/credentials', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const clientId = req.body?.clientId;
            let clientSecret = req.body?.clientSecret;
            const existing = await getUserPluggyCredentials(uid);
            if (!String(clientSecret ?? '').trim() && existing) {
                clientSecret = existing.clientSecret;
            }
            const cid = String(clientId ?? '').trim() || existing?.clientId || '';
            const sec = String(clientSecret ?? '').trim();
            await testPluggyCredentials(cid, sec);
            await upsertUserPluggyCredentials(uid, clientId, clientSecret);
            clearPluggyApiKeyCache(uid);
            res.json({ ok: true, tested: true });
        } catch (e) {
            console.error('PUT /api/open-finance/credentials', e);
            const code = e.statusCode || 500;
            res.status(code).json({ error: e.message || 'Erro ao salvar credenciais' });
        }
    });

    app.delete('/api/open-finance/credentials', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            await deleteUserPluggyCredentials(uid);
            clearPluggyApiKeyCache(uid);
            res.json({ ok: true });
        } catch (e) {
            console.error('DELETE /api/open-finance/credentials', e);
            res.status(500).json({ error: e.message || 'Erro ao remover credenciais' });
        }
    });

    app.post('/api/open-finance/credentials/test', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            let clientId = req.body?.clientId;
            let clientSecret = req.body?.clientSecret;
            const saved = await getUserPluggyCredentials(uid);
            if (!String(clientId ?? '').trim() && saved) clientId = saved.clientId;
            if (!String(clientSecret ?? '').trim() && saved) clientSecret = saved.clientSecret;
            await testPluggyCredentials(clientId, clientSecret);
            res.json({ ok: true });
        } catch (e) {
            console.error('POST /api/open-finance/credentials/test', e);
            const code = e.statusCode || 500;
            res.status(code).json({ error: e.message || 'Credenciais inválidas' });
        }
    });

    app.get('/api/open-finance/items/:itemId/accounts', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const itemId = String(req.params.itemId ?? '').trim();
            const pluggyAccounts = await listPluggyAccountsForItem(uid, itemId);
            const linkable = await listLinkableAccountsForUser(uid);
            const suggestions = suggestPluggyAccountLinks(
                linkable.map((a) => ({ id: a.id, name: a.name })),
                pluggyAccounts
            );
            res.json({
                itemId,
                pluggyAccounts: pluggyAccounts.map((a) => ({
                    id: a.id,
                    name: a.name ?? a.marketingName,
                    type: a.type,
                    subtype: a.subtype,
                    number: a.number
                })),
                suggestions
            });
        } catch (e) {
            console.error('GET /api/open-finance/items/.../accounts', e);
            const code = e.statusCode || 500;
            res.status(code).json({ error: e.message || 'Erro ao buscar contas' });
        }
    });

    app.post('/api/open-finance/items/:itemId/auto-link', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const itemId = String(req.params.itemId ?? '').trim();
            const result = await autoLinkPluggyItemToLocalAccounts(uid, itemId);
            res.json(result);
        } catch (e) {
            console.error('POST /api/open-finance/items/.../auto-link', e);
            const code = e.statusCode || 500;
            res.status(code).json({ error: e.message || 'Erro ao vincular contas' });
        }
    });

    app.put('/api/open-finance/accounts/:accountId/link', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const accountId = String(req.params.accountId ?? '').trim();
            await setAccountPluggyLink(
                uid,
                accountId,
                req.body?.pluggyItemId,
                req.body?.pluggyAccountId
            );
            res.json({ ok: true });
        } catch (e) {
            console.error('PUT /api/open-finance/accounts/.../link', e);
            const code = e.statusCode || 500;
            res.status(code).json({ error: e.message || 'Erro ao vincular conta' });
        }
    });

    app.delete('/api/open-finance/accounts/:accountId/link', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const accountId = String(req.params.accountId ?? '').trim();
            await clearAccountPluggyLink(uid, accountId);
            res.json({ ok: true });
        } catch (e) {
            console.error('DELETE /api/open-finance/accounts/.../link', e);
            const code = e.statusCode || 500;
            res.status(code).json({ error: e.message || 'Erro ao desvincular conta' });
        }
    });

    app.post('/api/open-finance/sync-expenses', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const year = parseYear(req.body?.year);
            const monthIndex = parseMonthIndex(req.body?.monthIndex ?? req.body?.month);
            if (year == null || monthIndex == null) {
                return res.status(400).json({ error: 'Informe year e monthIndex (0–11)' });
            }
            const result = await syncPluggyExpensesForMonth(uid, year, monthIndex);
            res.json(result);
        } catch (e) {
            console.error('POST /api/open-finance/sync-expenses', e);
            const code = e.statusCode || 500;
            res.status(code).json({ error: e.message || 'Erro ao sincronizar saídas' });
        }
    });
}