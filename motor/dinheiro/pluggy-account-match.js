function norm(s) {
    return String(s ?? '')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

const PLUGGY_TYPE_HINT = new Map([
    ['BANK', 'conta'],
    ['CREDIT', 'cartao'],
    ['CREDIT_CARD', 'cartao'],
    ['SAVINGS_ACCOUNT', 'poupanca']
]);

function localMatchNames(localName) {
    const n = norm(localName);
    const names = new Set([n]);
    if (n === 'mp' || n === 'mercado') names.add('mercado pago');
    if (n.includes('mercado') && n.includes('pago')) names.add('mercado pago');
    return [...names];
}

function scorePairOnce(a, pluggyAccount) {
    const pName = norm(pluggyAccount.name ?? pluggyAccount.marketingName);
    const pNumber = norm(pluggyAccount.number);
    if (!a || !pName) return 0;
    if (a === pName) return 100;
    if (a.includes(pName) || pName.includes(a)) return 80;
    const aTokens = a.split(/\s+/).filter((t) => t.length > 2);
    const pTokens = pName.split(/\s+/).filter((t) => t.length >= 2);
    let hits = 0;
    for (const t of aTokens) {
        if (pTokens.some((u) => u.includes(t) || t.includes(u))) hits += 1;
    }
    for (const pt of pTokens) {
        if (pt.length >= 2 && a.includes(pt)) hits += 1;
    }
    if (hits >= 2) return 60 + hits * 5;
    if (hits === 1) return 40;
    if (pNumber && a.includes(pNumber.slice(-4))) return 35;
    const subtype = String(pluggyAccount.subtype ?? pluggyAccount.type ?? '').toUpperCase();
    const hint = PLUGGY_TYPE_HINT.get(subtype) ?? '';
    if (hint && a.includes(hint)) return 25;
    return 0;
}

function scorePair(localName, pluggyAccount) {
    let best = 0;
    for (const variant of localMatchNames(localName)) {
        best = Math.max(best, scorePairOnce(variant, pluggyAccount));
    }
    return best;
}

/**
 * @param {Array<{ id: string, name: string }>} localAccounts
 * @param {Array<Record<string, unknown>>} pluggyAccounts
 */
export function suggestPluggyAccountLinks(localAccounts, pluggyAccounts) {
    const locals = localAccounts ?? [];
    const pluggy = pluggyAccounts ?? [];
    const usedLocal = new Set();
    const suggestions = [];

    for (const pa of pluggy) {
        const pluggyAccountId = String(pa.id ?? '').trim();
        if (!pluggyAccountId) continue;
        let best = null;
        let bestScore = 0;
        for (const loc of locals) {
            if (usedLocal.has(loc.id)) continue;
            const sc = scorePair(loc.name, pa);
            if (sc > bestScore) {
                bestScore = sc;
                best = loc;
            }
        }
        if (best && bestScore >= 35) {
            usedLocal.add(best.id);
            suggestions.push({
                pluggyAccountId,
                pluggyAccountName: String(pa.name ?? pa.marketingName ?? 'Conta Pluggy').trim(),
                localAccountId: best.id,
                localAccountName: best.name,
                score: bestScore
            });
        } else {
            suggestions.push({
                pluggyAccountId,
                pluggyAccountName: String(pa.name ?? pa.marketingName ?? 'Conta Pluggy').trim(),
                localAccountId: null,
                localAccountName: null,
                score: bestScore
            });
        }
    }
    return suggestions;
}