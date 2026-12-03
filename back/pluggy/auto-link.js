import { suggestPluggyAccountLinks } from '../../motor/dinheiro/pluggy-account-match.js';
import { listLinkableAccountsForUser, setAccountPluggyLink } from './account-link.js';
import { listPluggyAccountsForItem } from './client.js';
import { isPluggyConfiguredForUser } from './credentials.js';

/**
 * Busca contas na Pluggy pelo Item ID e vincula às contas locais do titular (match por nome).
 * @param {string} uid
 * @param {string} itemId
 * @param {{ minScore?: number }} opts
 */
export async function autoLinkPluggyItemToLocalAccounts(uid, itemId, opts = {}) {
    if (!(await isPluggyConfiguredForUser(uid))) {
        const err = new Error('Configure as credenciais Pluggy antes de vincular');
        err.statusCode = 400;
        throw err;
    }
    const minScore = opts.minScore ?? 35;
    const pluggyAccounts = await listPluggyAccountsForItem(uid, itemId);
    const linkable = await listLinkableAccountsForUser(uid);
    const suggestions = suggestPluggyAccountLinks(
        linkable.map((a) => ({ id: a.id, name: a.name })),
        pluggyAccounts
    );

    const linked = [];
    const unmatched = [];

    for (const s of suggestions) {
        if (s.localAccountId && s.score >= minScore) {
            await setAccountPluggyLink(uid, s.localAccountId, itemId, s.pluggyAccountId);
            linked.push(s);
        } else {
            unmatched.push({
                pluggyAccountId: s.pluggyAccountId,
                pluggyAccountName: s.pluggyAccountName,
                bestScore: s.score,
                bestLocalName: s.localAccountName
            });
        }
    }

    return {
        itemId: String(itemId).trim(),
        pluggyAccountsFound: pluggyAccounts.length,
        linked,
        unmatched
    };
}