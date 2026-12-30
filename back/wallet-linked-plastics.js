import crypto from 'node:crypto';
import { query } from './db.js';
import {
    ACCOUNT_FROM_JOIN,
    ACCOUNT_SELECT_FIELDS,
    accountsVisibleToUserSql,
    assertAccountUniquenessInHousehold
} from './household.js';
import {
    findOrphanPlasticToLink,
    missingLinkedPlasticTypes
} from '../motor/dinheiro/wallet-linked-plastics.js';

async function accountsRawForUser(uid) {
    const { rows } = await query(
        `SELECT ${ACCOUNT_SELECT_FIELDS}
         ${ACCOUNT_FROM_JOIN}
         WHERE ${accountsVisibleToUserSql(1)}`,
        [uid]
    );
    return rows;
}

/**
 * Cria o cartão de crédito ligado à conta-mãe quando a função está marcada
 * e ainda não existe plástico. Débito não vira opção: o pagamento é o PIX.
 */
export async function ensureLinkedPlastics(uid, accountId) {
    const accounts = await accountsRawForUser(uid);
    const account = accounts.find((a) => String(a.id) === String(accountId));
    if (!account) return [];

    const missing = missingLinkedPlasticTypes(account, accounts);
    const created = [];
    for (const plasticType of missing) {
        const orphan = findOrphanPlasticToLink(account, accounts, plasticType);
        if (orphan) {
            await query(
                `UPDATE accounts a
                 SET linked_account_id = $1
                 WHERE a.id = $2 AND ${accountsVisibleToUserSql(3)}`,
                [account.id, orphan.id, uid]
            );
            created.push({
                id: orphan.id,
                name: orphan.name,
                type: plasticType,
                linkedExisting: true
            });
            accounts.push({ ...orphan, linkedAccountId: account.id });
            continue;
        }

        const id = crypto.randomUUID();
        const isCredit = plasticType === 'cartao_credito';
        const candidate = {
            id,
            name: account.name,
            type: plasticType,
            holderUserId: account.holderUserId ?? account.userId,
            userId: account.userId,
            linkedAccountId: account.id
        };
        try {
            await assertAccountUniquenessInHousehold(uid, candidate);
        } catch {
            continue;
        }
        const walletFns = JSON.stringify([isCredit ? 'credit' : 'debit']);
        await query(
            `INSERT INTO accounts (
                id, user_id, household_id, holder_user_id, name, type, initial_balance, holder_name,
                plastic_tone, plastic_color, "limit", close_day, due_day, linked_account_id,
                wallet_functions, is_primary_cash
             ) VALUES (
                $1,$2,$3,$4,$5,$6,0,$7,
                $8,$9,$10,$11,$12,$13,
                $14::jsonb,false
             )`,
            [
                id,
                account.userId,
                account.householdId,
                account.holderUserId ?? account.userId,
                account.name,
                plasticType,
                account.holderName ?? null,
                account.plasticTone ?? null,
                account.plasticColor ?? null,
                isCredit ? (account.limit ?? null) : null,
                isCredit ? (account.closeDay ?? null) : null,
                isCredit ? (account.dueDay ?? null) : null,
                account.id,
                walletFns
            ]
        );
        created.push({ id, name: account.name, type: plasticType });
        accounts.push(candidate);
    }
    return created;
}

/** Garante crédito ligado em contas que já tinham `walletFunctions` antes do auto-link existir. */
export async function ensureAllLinkedPlasticsForUser(uid) {
    const accounts = await accountsRawForUser(uid);
    const needs = accounts.filter((a) => missingLinkedPlasticTypes(a, accounts).length > 0);
    const created = [];
    for (const { id } of needs) {
        created.push(...(await ensureLinkedPlastics(uid, id)));
    }
    return created;
}
