import crypto from 'node:crypto';
import { query } from './db.js';
import { referenceOnlyForUserMovement } from './reference-only.js';
import { fetchAccountByIdForUser } from './household.js';
import {
    reconcileRecurrenceSeriesPeersForDisplay,
    recurrenceSeriesNeedsRepair
} from '../motor/dinheiro/recurrence-series-reconcile.js';
import { isCreditCardType } from '../motor/dinheiro/account-type.js';
import { isCardFaturaLinkedSubscription } from '../motor/dinheiro/credit-installments.js';
import {
    calendarDayKeyFromDate,
    monthKeyFromDate
} from '../motor/dinheiro/cash-out-periods.js';
import { movementCivilDate } from '../motor/dinheiro/movement-date.js';
import {
    findShadowInstallmentContract,
    installmentCountFromRow
} from '../motor/dinheiro/formal-recurrence-series-maintenance.js';
import { cashOutConfirmedJsonForSeriesCompetence } from '../motor/dinheiro/shadow-installment-cash-out.js';

function sortSiblingsByDate(siblings) {
    return [...siblings].sort(
        (a, b) => movementCivilDate(a.date).getTime() - movementCivilDate(b.date).getTime()
    );
}

/** Herda confirmação só para a mesma competência civil (contrato sombra N×). */
async function confirmedMonthFromShadowContract(uid, template, date, siblingsForLookup = null) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return null;
    const { rows } = await query(
        `SELECT
            id,
            account_id AS "accountId",
            description,
            date,
            installment_count AS "installmentCount",
            recurrence_group_id AS "recurrenceGroupId",
            cash_out_confirmed_periods AS "cashOutConfirmedPeriods"
         FROM expenses
         WHERE user_id = $1`,
        [uid]
    );
    const peers =
        siblingsForLookup ??
        rows.filter((r) => String(r.recurrenceGroupId ?? '') === String(template?.recurrenceGroupId ?? ''));
    const shadow = findShadowInstallmentContract(rows, peers.length ? peers : [template]);
    if (!shadow) return null;
    const startPeer = peers.length ? peers : [template];
    const nContract = installmentCountFromRow(shadow);
    const sorted = [...startPeer].sort(
        (a, b) => movementCivilDate(a.date).getTime() - movementCivilDate(b.date).getTime()
    );
    const startOrd = movementCivilDate(sorted[0]?.date);
    const competenceOrd =
        d.getFullYear() * 12 + d.getMonth() - (startOrd.getFullYear() * 12 + startOrd.getMonth());
    if (competenceOrd < 0 || competenceOrd >= nContract) return null;

    return cashOutConfirmedJsonForSeriesCompetence([shadow], d);
}

/** Corrige mês fantasma / falta no fim da série formal (ex. Bruna: remove 2025, cria dez/2026). */
export async function repairRecurrenceGroupSchedule(uid, recurrenceGroupId, opts = {}) {
    const gid = String(recurrenceGroupId ?? '').trim();
    if (!gid) return false;
    let siblings = opts.preloadedSiblings;
    if (!Array.isArray(siblings)) {
        const { rows } = await query(
            `SELECT
                id,
                user_id AS "userId",
                account_id AS "accountId",
                category,
                subcategory,
                amount,
                description,
                date,
                is_paid AS "isPaid",
                is_cofrinho AS "isCofrinho",
                is_fixed AS "isFixed",
                recurrence_group_id AS "recurrenceGroupId"
             FROM expenses
             WHERE user_id = $1 AND recurrence_group_id = $2
             ORDER BY date`,
            [uid, gid]
        );
        siblings = rows;
    } else {
        siblings = sortSiblingsByDate(siblings);
    }
    if (!recurrenceSeriesNeedsRepair(siblings)) return false;

    const plan = reconcileRecurrenceSeriesPeersForDisplay(siblings);
    const keepIds = new Set();
    for (const row of plan) {
        if (!row.synthetic && row.expense?.id) keepIds.add(String(row.expense.id));
    }
    for (const row of siblings) {
        if (!keepIds.has(String(row.id))) {
            await query(`DELETE FROM expenses WHERE user_id = $1 AND id = $2`, [uid, row.id]);
        }
    }

    const template = siblings.find((s) => keepIds.has(String(s.id))) ?? siblings[0];
    for (const row of plan) {
        if (!row.synthetic) continue;
        const exp = row.expense;
        const refOnly = await referenceOnlyForUserMovement(uid, exp.date);
        const expenseId = crypto.randomUUID();
        const inheritedConfirmed = await confirmedMonthFromShadowContract(uid, template, exp.date, siblings);
        await query(
            `INSERT INTO expenses (
                id, user_id, account_id, category, subcategory, amount, description,
                date, created_at, is_paid, is_cofrinho, installment_count,
                recurring_monthly, recurrence_group_id, is_fixed, reference_only,
                cash_out_confirmed_periods
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now(),$9,$10,1,$11,$12,$13,$14,$15)`,
            [
                expenseId,
                uid,
                template.accountId,
                template.category,
                template.subcategory,
                template.amount,
                template.description,
                exp.date,
                false,
                template.isCofrinho ?? false,
                false,
                gid,
                template.isFixed ?? false,
                refOnly,
                inheritedConfirmed
            ]
        );
    }
    return true;
}

/** Série «um mês por linha» → um template `recurring_monthly` (aluguel / conta fixa). */
export async function consolidateRecurrenceGroupToRecurringMonthly(uid, recurrenceGroupId, keepId, anchorDate) {
    const gid = String(recurrenceGroupId ?? '').trim();
    const keep = String(keepId ?? '').trim();
    if (!gid || !keep) return;
    const { rows: siblings } = await query(
        `SELECT
            id,
            date,
            is_paid AS "isPaid",
            cash_out_confirmed_periods AS "cashOutConfirmedPeriods"
         FROM expenses
         WHERE user_id = $1 AND recurrence_group_id = $2
         ORDER BY date`,
        [uid, gid]
    );
    if (siblings.length < 1) return;
    if (siblings.length < 2) {
        await query(
            `UPDATE expenses
             SET recurrence_group_id = NULL,
                 recurring_monthly = true,
                 installment_count = 1,
                 date = COALESCE($1, date)
             WHERE user_id = $2 AND id = $3`,
            [movementCivilDate(anchorDate), uid, keep]
        );
        return;
    }

    const confirmed = new Set();
    let anchor = movementCivilDate(anchorDate);
    const civilPeers = siblings
        .map((row) => movementCivilDate(row.date))
        .filter((d) => !Number.isNaN(d.getTime()));
    if (Number.isNaN(anchor.getTime()) && civilPeers.length > 0) {
        const byYear = new Map();
        for (const d of civilPeers) {
            const y = d.getFullYear();
            byYear.set(y, (byYear.get(y) || 0) + 1);
        }
        let bestYear = civilPeers[0].getFullYear();
        let bestCount = 0;
        for (const [y, c] of byYear) {
            if (c > bestCount) {
                bestCount = c;
                bestYear = y;
            }
        }
        const inBestYear = civilPeers.filter((d) => d.getFullYear() === bestYear).sort((a, b) => a - b);
        anchor = inBestYear[0] ?? civilPeers.sort((a, b) => a - b)[0];
    }
    if (Number.isNaN(anchor.getTime())) anchor = new Date();

    for (const row of siblings) {
        if (row.isPaid === true) {
            const d = movementCivilDate(row.date);
            if (!Number.isNaN(d.getTime())) {
                confirmed.add(calendarDayKeyFromDate(d));
                confirmed.add(monthKeyFromDate(d));
            }
        }
        const raw = row.cashOutConfirmedPeriods;
        if (raw == null || raw === '') continue;
        try {
            const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (!Array.isArray(arr)) continue;
            for (const k of arr) {
                const s = String(k ?? '').trim();
                if (s) confirmed.add(s);
            }
        } catch {
            /* ignore */
        }
    }
    const cashJson = confirmed.size > 0 ? JSON.stringify([...confirmed].sort()) : null;

    await query(
        `DELETE FROM expenses
         WHERE user_id = $1 AND recurrence_group_id = $2 AND id <> $3`,
        [uid, gid, keep]
    );
    await query(
        `UPDATE expenses
         SET recurrence_group_id = NULL,
             recurring_monthly = true,
             installment_count = 1,
             cash_out_confirmed_periods = COALESCE($1, cash_out_confirmed_periods),
             date = $2
         WHERE user_id = $3 AND id = $4`,
        [cashJson, anchor, uid, keep]
    );
}

/** Série 1×/mês no cartão (assinatura) → um lançamento `recurring_monthly` infinito. */
export async function consolidateCardSubscriptionRecurrenceGroup(uid, recurrenceGroupId, opts = {}) {
    const gid = String(recurrenceGroupId ?? '').trim();
    if (!gid) return false;
    let siblings = opts.preloadedSiblings;
    if (!Array.isArray(siblings)) {
        const { rows } = await query(
            `SELECT
                id,
                user_id AS "userId",
                account_id AS "accountId",
                category,
                subcategory,
                amount,
                description,
                date,
                installment_count AS "installmentCount",
                recurring_monthly AS "recurringMonthly",
                recurrence_group_id AS "recurrenceGroupId",
                is_fixed AS "isFixed"
             FROM expenses
             WHERE user_id = $1 AND recurrence_group_id = $2
             ORDER BY date`,
            [uid, gid]
        );
        siblings = rows;
    } else {
        siblings = sortSiblingsByDate(siblings);
    }
    if (siblings.length < 2) return false;
    if (recurrenceSeriesNeedsRepair(siblings)) return false;

    const accountId = siblings[0]?.accountId ?? siblings[0]?.account_id;
    const account =
        opts.account ??
        (accountId != null ? await fetchAccountByIdForUser(uid, accountId) : null);
    if (!account || !isCreditCardType(account.type)) return false;
    if (!siblings.every((s) => isCardFaturaLinkedSubscription(s, account))) return false;
    if (
        siblings.some((s) => {
            const n = Math.max(1, parseInt(String(s.installmentCount ?? '1'), 10) || 1);
            return n >= 2;
        })
    ) {
        return false;
    }

    const keep = sortSiblingsByDate(siblings)[0] ?? siblings[0];
    await consolidateRecurrenceGroupToRecurringMonthly(uid, gid, keep.id, keep.date);
    return true;
}