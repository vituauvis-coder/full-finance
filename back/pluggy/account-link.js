import { query } from '../db.js';
import { accountsVisibleToUserSql } from '../household.js';

function httpError(message, statusCode = 400) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
}

/** Contas que o usuário pode vincular ao Open Finance (titular da conta). */
export async function listLinkableAccountsForUser(uid) {
    const { rows } = await query(
        `SELECT
            a.id,
            a.name,
            a.type,
            a.pluggy_item_id AS "pluggyItemId",
            a.pluggy_account_id AS "pluggyAccountId"
         FROM accounts a
         WHERE ${accountsVisibleToUserSql(1)}
           AND COALESCE(a.holder_user_id, a.user_id) = $1
         ORDER BY LOWER(a.name)`,
        [uid]
    );
    return rows;
}

export async function assertAccountLinkableByUser(accountId, uid) {
    const { rows } = await query(
        `SELECT a.id, a.name
         FROM accounts a
         WHERE a.id = $1
           AND ${accountsVisibleToUserSql(2)}
           AND COALESCE(a.holder_user_id, a.user_id) = $2
         LIMIT 1`,
        [accountId, uid]
    );
    if (!rows[0]) throw httpError('Conta não encontrada ou você não é o titular', 404);
    return rows[0];
}

export async function setAccountPluggyLink(uid, accountId, pluggyItemId, pluggyAccountId) {
    await assertAccountLinkableByUser(accountId, uid);
    const itemId = String(pluggyItemId ?? '').trim();
    const accId = String(pluggyAccountId ?? '').trim();
    if (!itemId || !accId) {
        throw httpError('Informe o Item ID e o Account ID da Pluggy');
    }
    await query(
        `UPDATE accounts
         SET pluggy_item_id = $3, pluggy_account_id = $4
         WHERE id = $1
           AND COALESCE(holder_user_id, user_id) = $2`,
        [accountId, uid, itemId, accId]
    );
}

export async function clearAccountPluggyLink(uid, accountId) {
    await assertAccountLinkableByUser(accountId, uid);
    await query(
        `UPDATE accounts
         SET pluggy_item_id = NULL, pluggy_account_id = NULL
         WHERE id = $1
           AND COALESCE(holder_user_id, user_id) = $2`,
        [accountId, uid]
    );
}