import { INSTITUTION_ACCOUNT_TYPES, normalizeInstitutionKey } from './account-uniqueness.js';

/**
 * Só o crédito vira plástico na forma de pagamento.
 * Débito sai pela conta (PIX), como nos outros bancos.
 */
const PLASTIC_TYPE_BY_KIND = [['credit', 'cartao_credito']];

function walletKinds(account) {
    const raw = account?.walletFunctions ?? account?.wallet_functions;
    if (!Array.isArray(raw)) return [];
    return raw.map((k) => String(k ?? '').trim()).filter(Boolean);
}

function holderId(account) {
    return String(account?.holderUserId ?? account?.holder_user_id ?? account?.userId ?? account?.user_id ?? '').trim();
}

function linkedId(account) {
    return String(account?.linkedAccountId ?? account?.linked_account_id ?? '').trim();
}

/**
 * Cartão de crédito que falta para a conta aparecer em Cartões.
 * A lista de pagamento lê `type = cartao_credito`, não a função na conta corrente.
 * Débito não entra aqui: o pagamento é o PIX da própria conta.
 * Não cria outro plástico se já existe um do mesmo tipo, titular e nome — mesmo ligado a outra linha.
 *
 * @param {object} account
 * @param {object[]} accounts
 * @returns {string[]} tipos a criar, ex. `['cartao_credito']`
 */
export function missingLinkedPlasticTypes(account, accounts) {
    const type = String(account?.type ?? '');
    if (!INSTITUTION_ACCOUNT_TYPES.has(type)) return [];
    const id = String(account?.id ?? '').trim();
    if (!id) return [];

    const kinds = new Set(walletKinds(account));
    const nameKey = normalizeInstitutionKey(account?.name);
    const holder = holderId(account);
    const list = Array.isArray(accounts) ? accounts : [];

    const missing = [];
    for (const [kind, plasticType] of PLASTIC_TYPE_BY_KIND) {
        if (!kinds.has(kind)) continue;
        const already = list.some((other) => {
            if (String(other?.id ?? '') === id) return false;
            if (String(other?.type ?? '') !== plasticType) return false;
            if (linkedId(other) === id) return true;
            if (!nameKey || normalizeInstitutionKey(other?.name) !== nameKey) return false;
            const otherHolder = holderId(other);
            return !holder || !otherHolder || otherHolder === holder;
        });
        if (!already) missing.push(plasticType);
    }
    return missing;
}

/**
 * Plástico do mesmo tipo, titular e nome que ainda não está ligado a uma conta.
 * Usado para religar um cartão órfão em vez de criar outro.
 */
export function findOrphanPlasticToLink(account, accounts, plasticType) {
    const id = String(account?.id ?? '').trim();
    if (!id) return null;
    const nameKey = normalizeInstitutionKey(account?.name);
    const holder = holderId(account);
    const list = Array.isArray(accounts) ? accounts : [];
    return (
        list.find((other) => {
            if (String(other?.id ?? '') === id) return false;
            if (String(other?.type ?? '') !== plasticType) return false;
            if (linkedId(other)) return false;
            if (!nameKey || normalizeInstitutionKey(other?.name) !== nameKey) return false;
            const otherHolder = holderId(other);
            return !holder || !otherHolder || otherHolder === holder;
        }) ?? null
    );
}
