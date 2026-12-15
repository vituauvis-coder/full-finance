import { isCreditCardType } from './account-type.js';
import { isCardFaturaLinkedSubscription } from './credit-installments.js';
import { recurrenceSeriesNeedsRepair } from './recurrence-series-reconcile.js';

function recurrenceGroupIdFromRow(row) {
    const gid = row?.recurrenceGroupId ?? row?.recurrence_group_id;
    if (gid == null) return '';
    return String(gid).trim();
}

/**
 * @param {object[]} rows
 * @returns {Map<string, object[]>}
 */
export function groupExpensesByRecurrenceGroupId(rows) {
    const map = new Map();
    if (!Array.isArray(rows)) return map;
    for (const row of rows) {
        const gid = recurrenceGroupIdFromRow(row);
        if (!gid) continue;
        const list = map.get(gid);
        if (list) list.push(row);
        else map.set(gid, [row]);
    }
    return map;
}

/**
 * Grupos em que `repairRecurrenceGroupSchedule` faria alterações no banco.
 * @param {Map<string, object[]>} groups
 * @returns {Set<string>}
 */
export function recurrenceGroupIdsNeedingScheduleRepair(groups) {
    const out = new Set();
    if (!groups || typeof groups.entries !== 'function') return out;
    for (const [gid, siblings] of groups) {
        if (!gid || !Array.isArray(siblings) || siblings.length < 2) continue;
        if (recurrenceSeriesNeedsRepair(siblings)) out.add(gid);
    }
    return out;
}

function installmentCountAtLeastTwo(expense) {
    const n = Math.max(1, parseInt(String(expense?.installmentCount ?? expense?.installment_count ?? '1'), 10) || 1);
    return n >= 2;
}

/**
 * Espelha elegibilidade de `consolidateCardSubscriptionRecurrenceGroup` (antes do SELECT).
 * @param {Map<string, object[]>} groups
 * @param {Map<string, { type?: string }>} accountById
 * @returns {Set<string>}
 */
export function recurrenceGroupIdsNeedingCardSubscriptionConsolidation(groups, accountById) {
    const out = new Set();
    if (!groups || typeof groups.entries !== 'function') return out;
    const accounts = accountById instanceof Map ? accountById : new Map();
    for (const [gid, siblings] of groups) {
        if (!gid || !Array.isArray(siblings) || siblings.length < 2) continue;
        if (recurrenceSeriesNeedsRepair(siblings)) continue;
        const accountId = siblings[0]?.accountId ?? siblings[0]?.account_id;
        const account = accountId != null ? accounts.get(String(accountId)) : null;
        if (!account || !isCreditCardType(account.type)) continue;
        if (!siblings.every((s) => isCardFaturaLinkedSubscription(s, account))) continue;
        if (siblings.some((s) => installmentCountAtLeastTwo(s))) continue;
        out.add(gid);
    }
    return out;
}