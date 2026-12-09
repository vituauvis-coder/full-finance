import crypto from 'node:crypto';
import { referenceOnlyForUserMovement } from './reference-only.js';

/**
 * Corrige séries quebradas no banco (divisão de aluguel sem grupo, contrato 12× duplicado no meio da série).
 */
export async function repairUserExpenseSeries(uid, queryFn) {
    await repairMisclassifiedCardAssinaturaContracts(uid, queryFn);
    await repairLegacySplitRentApartamento906b(uid, queryFn);
    await removeDuplicateInstallmentAnchorInRecurrenceGroup(uid, queryFn);
    await ensureMonthlySeriesThroughCurrentMonth(uid, queryFn, {
        descriptionLike: 'Emprestimo da reforma do apartamento%',
        anchorDay: 1
    });
}

/**
 * Apple Cloud–like: categoria Assinaturas no cartão com `installment_count` ≥ 2 (migração série→contrato).
 */
async function repairMisclassifiedCardAssinaturaContracts(uid, queryFn) {
    const { rowCount } = await queryFn(
        `UPDATE expenses e
         SET installment_count = 1,
             recurring_monthly = true,
             recurrence_group_id = NULL
         FROM accounts a
         WHERE e.account_id = a.id
           AND e.user_id = a.user_id
           AND e.user_id = $1
           AND lower(trim(e.category)) LIKE 'assinatur%'
           AND COALESCE(e.installment_count, 1) >= 2
           AND (
             lower(COALESCE(a.type, '')) LIKE '%credito%'
             OR lower(COALESCE(a.type, '')) LIKE '%crédito%'
             OR a.type IN ('cartao_credito', 'credit')
           )`,
        [uid]
    );
    return (rowCount ?? 0) > 0;
}

/** «Divisão — apartamento 906b»: 1 linha/mês, grupo formal — não `recurring_monthly` infinito. */
async function repairLegacySplitRentApartamento906b(uid, queryFn) {
    const { rows } = await queryFn(
        `SELECT id, recurrence_group_id AS "recurrenceGroupId"
         FROM expenses
         WHERE user_id = $1
           AND description ILIKE 'Divisão — apartamento 906b%'
           AND COALESCE(installment_count, 1) <= 1
         ORDER BY date`,
        [uid]
    );
    if (rows.length < 2) return;
    const existingGid = rows.map((r) => r.recurrenceGroupId).find((g) => g != null && String(g).trim());
    const gid = existingGid ? String(existingGid).trim() : crypto.randomUUID();
    const ids = rows.map((r) => r.id);
    await queryFn(
        `UPDATE expenses
         SET recurrence_group_id = $2,
             recurring_monthly = false,
             installment_count = 1
         WHERE user_id = $1 AND id = ANY($3::uuid[])`,
        [uid, gid, ids]
    );
}

/**
 * Remove o lançamento «contrato N×» (valor total) quando já existem linhas mensais no mesmo grupo.
 */
async function removeDuplicateInstallmentAnchorInRecurrenceGroup(uid, queryFn) {
    /** Mantém o id (divisões podem apontar `source_expense_id`) — só desliga do grupo formal. */
    await queryFn(
        `UPDATE expenses e
         SET recurrence_group_id = NULL
         WHERE e.user_id = $1
           AND e.recurrence_group_id IS NOT NULL
           AND COALESCE(e.installment_count, 0) >= 2
           AND EXISTS (
             SELECT 1 FROM expenses s
             WHERE s.user_id = e.user_id
               AND s.recurrence_group_id = e.recurrence_group_id
               AND s.id <> e.id
               AND COALESCE(s.installment_count, 1) <= 1
           )`,
        [uid]
    );
}

/**
 * Série mensal formal: se o último mês é o mês anterior ao civil atual, cria a linha faltante.
 */
async function ensureMonthlySeriesThroughCurrentMonth(
    uid,
    queryFn,
    { descriptionLike, anchorDay = 1 }
) {
    const { rows: groups } = await queryFn(
        `SELECT recurrence_group_id AS gid, COUNT(*)::int AS n, MAX(date) AS last_date
         FROM expenses
         WHERE user_id = $1
           AND recurrence_group_id IS NOT NULL
           AND description ILIKE $2
           AND COALESCE(installment_count, 1) <= 1
         GROUP BY recurrence_group_id
         HAVING COUNT(*) >= 2`,
        [uid, descriptionLike]
    );
    if (!groups.length) return;

    const now = new Date();
    const curOrd = now.getFullYear() * 12 + now.getMonth();

    for (const g of groups) {
        const gid = String(g.gid ?? '').trim();
        if (!gid) continue;
        const last = g.last_date instanceof Date ? g.last_date : new Date(g.last_date);
        if (Number.isNaN(last.getTime())) continue;
        const lastOrd = last.getFullYear() * 12 + last.getMonth();
        if (lastOrd >= curOrd) continue;

        const { rows: templateRows } = await queryFn(
            `SELECT
                account_id AS "accountId",
                category,
                subcategory,
                amount,
                description,
                is_cofrinho AS "isCofrinho",
                is_fixed AS "isFixed"
             FROM expenses
             WHERE user_id = $1 AND recurrence_group_id = $2
             ORDER BY date DESC
             LIMIT 1`,
            [uid, gid]
        );
        const template = templateRows[0];
        if (!template) continue;

        for (let ord = lastOrd + 1; ord <= curOrd; ord += 1) {
            const y = Math.floor(ord / 12);
            const m = ord % 12;
            const lastDay = new Date(y, m + 1, 0).getDate();
            const day = Math.min(Math.max(1, anchorDay), lastDay);
            const d = new Date(y, m, day, 12, 0, 0, 0);
            const { rows: exists } = await queryFn(
                `SELECT id FROM expenses
                 WHERE user_id = $1 AND recurrence_group_id = $2
                   AND date >= $3::date AND date < ($3::date + interval '1 month')
                 LIMIT 1`,
                [uid, gid, d]
            );
            if (exists.length) continue;
            const refOnly = await referenceOnlyForUserMovement(uid, d);
            await queryFn(
                `INSERT INTO expenses (
                    id, user_id, account_id, category, subcategory, amount, description,
                    date, is_paid, is_cofrinho, installment_count, recurring_monthly,
                    recurrence_group_id, is_fixed, reference_only
                 ) VALUES (
                    $1,$2,$3,$4,$5,$6,$7,
                    $8,false,$9,1,false,
                    $10,$11,$12
                 )`,
                [
                    crypto.randomUUID(),
                    uid,
                    template.accountId,
                    template.category,
                    template.subcategory,
                    template.amount,
                    template.description,
                    d,
                    template.isCofrinho ?? false,
                    gid,
                    template.isFixed ?? false,
                    refOnly
                ]
            );
        }
    }
}