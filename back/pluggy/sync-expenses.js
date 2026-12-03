import crypto from 'node:crypto';
import { query } from '../db.js';
import { accountsVisibleToUserSql } from '../household.js';
import { referenceOnlyForUserMovement } from '../reference-only.js';
import { isExternalRefUniqueViolation } from '../movement-trace.js';
import { safeUpsertBalanceSnapshot } from '../balance-snapshot.js';
import {
    civilMonthDateRangeIso,
    pluggyTransactionAmountPositive,
    pluggyTransactionDate,
    pluggyTransactionDescription,
    pluggyTransactionExternalRef,
    pluggyTransactionIsExpenseOutflow
} from '../../motor/dinheiro/pluggy-expense-sync.js';
import { isPluggyClientConfigured, listPluggyTransactionsForMonth } from './client.js';
import { isPluggyConfiguredForUser } from './credentials.js';

const PLUGGY_SOURCE = 'pluggy';
const PLUGGY_CATEGORY = 'Outros';

/**
 * Contas do usuário com Open Finance vinculado (só titular da conexão pode sincronizar).
 * @param {string} uid
 */
export async function listOpenFinanceAccountsForUser(uid) {
    const { rows } = await query(
        `SELECT
            a.id,
            a.name,
            a.pluggy_item_id AS "pluggyItemId",
            a.pluggy_account_id AS "pluggyAccountId",
            a.holder_user_id AS "holderUserId",
            a.user_id AS "userId"
         FROM accounts a
         WHERE ${accountsVisibleToUserSql(1)}
           AND a.pluggy_account_id IS NOT NULL
           AND trim(a.pluggy_account_id) <> ''
           AND COALESCE(a.holder_user_id, a.user_id) = $1
         ORDER BY a.name`,
        [uid]
    );
    return rows;
}

/**
 * @param {string} uid
 * @param {number} year
 * @param {number} monthIndex 0–11
 */
export async function syncPluggyExpensesForMonth(uid, year, monthIndex) {
    if (!(await isPluggyConfiguredForUser(uid))) {
        const err = new Error(
            'Open Finance não configurado — informe as credenciais Pluggy no Perfil'
        );
        err.statusCode = 503;
        throw err;
    }

    const range = civilMonthDateRangeIso(year, monthIndex);
    if (!range) {
        const err = new Error('Ano ou mês inválido');
        err.statusCode = 400;
        throw err;
    }

    const links = await listOpenFinanceAccountsForUser(uid);
    if (links.length === 0) {
        const err = new Error('Nenhuma conta com Open Finance vinculado');
        err.statusCode = 404;
        throw err;
    }

    let created = 0;
    let skipped = 0;
    let fetched = 0;

    for (const acc of links) {
        const pluggyAccountId = String(acc.pluggyAccountId).trim();
        const txs = await listPluggyTransactionsForMonth(uid, pluggyAccountId, range);
        fetched += txs.length;

        for (const tx of txs) {
            if (!pluggyTransactionIsExpenseOutflow(tx)) {
                skipped += 1;
                continue;
            }
            const amount = pluggyTransactionAmountPositive(tx);
            if (amount <= 0) {
                skipped += 1;
                continue;
            }
            const externalRef = pluggyTransactionExternalRef(tx);
            if (!externalRef) {
                skipped += 1;
                continue;
            }
            const dateStr = pluggyTransactionDate(tx);
            if (!dateStr) {
                skipped += 1;
                continue;
            }
            const description = pluggyTransactionDescription(tx);
            const movementDate = new Date(`${dateStr}T12:00:00`);
            const refOnly = await referenceOnlyForUserMovement(uid, movementDate);

            try {
                await query(
                    `INSERT INTO expenses (
                        id, user_id, account_id, category, subcategory, amount, description,
                        date, created_at, is_paid, is_cofrinho, installment_count,
                        cash_out_confirmed_periods, recurring_monthly, recurrence_group_id,
                        is_fixed, reference_only, source, external_ref
                     ) VALUES (
                        $1,$2,$3,$4,$5,$6,$7,
                        $8, now(), false, false, 1,
                        null, false, null,
                        false, $9, $10, $11
                     )`,
                    [
                        crypto.randomUUID(),
                        uid,
                        acc.id,
                        PLUGGY_CATEGORY,
                        null,
                        amount,
                        description,
                        movementDate,
                        refOnly,
                        PLUGGY_SOURCE,
                        externalRef
                    ]
                );
                created += 1;
            } catch (e) {
                if (isExternalRefUniqueViolation(e)) {
                    skipped += 1;
                    continue;
                }
                throw e;
            }
        }
    }

    if (created > 0) {
        await safeUpsertBalanceSnapshot(uid);
    }

    return {
        year,
        monthIndex,
        range,
        accounts: links.map((a) => ({ id: a.id, name: a.name })),
        fetched,
        created,
        skipped
    };
}