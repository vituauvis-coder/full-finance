import { calendarDayKeyFromDate } from './cash-out-periods.js';
import { monthKeyFromDate } from './finance-preferences.js';
import { movementCivilDate } from './movement-date.js';

function movementDateExpense(expense) {
    return movementCivilDate(expense?.date);
}

function dominantYearFromPeers(peers) {
    const counts = new Map();
    for (const e of peers) {
        const d = movementDateExpense(e);
        if (Number.isNaN(d.getTime())) continue;
        const y = d.getFullYear();
        counts.set(y, (counts.get(y) || 0) + 1);
    }
    let best = null;
    let bestN = 0;
    for (const [y, n] of counts) {
        if (n > bestN) {
            bestN = n;
            best = y;
        }
    }
    return best;
}

/**
 * Série mensal com mês fantasma (outro ano) ou buraco no fim — grade canónica para UI / reparo.
 * @returns {Array<{ expense: object, synthetic: boolean }>}
 */
export function reconcileRecurrenceSeriesPeersForDisplay(peers) {
    if (!Array.isArray(peers) || peers.length < 2) {
        return (peers || []).map((e) => ({ expense: e, synthetic: false }));
    }
    const dominant = dominantYearFromPeers(peers);
    if (dominant == null) {
        return [...peers]
            .sort((a, b) => movementDateExpense(a) - movementDateExpense(b))
            .map((e) => ({ expense: e, synthetic: false }));
    }

    const outliers = peers.filter((e) => movementDateExpense(e).getFullYear() !== dominant);
    const inDominant = peers
        .filter((e) => movementDateExpense(e).getFullYear() === dominant)
        .sort((a, b) => movementDateExpense(a) - movementDateExpense(b));

    if (outliers.length === 0) {
        return inDominant.map((e) => ({ expense: e, synthetic: false }));
    }
    if (inDominant.length < peers.length - outliers.length) {
        return [...peers]
            .sort((a, b) => movementDateExpense(a) - movementDateExpense(b))
            .map((e) => ({ expense: e, synthetic: false }));
    }

    const anchor = movementDateExpense(inDominant[0]);
    if (Number.isNaN(anchor.getTime())) {
        return [...peers].map((e) => ({ expense: e, synthetic: false }));
    }
    const day = anchor.getDate();
    const template = inDominant[0];
    const targetCount = peers.length;
    const byMonthKey = new Map();
    for (const e of peers) {
        const d = movementDateExpense(e);
        if (Number.isNaN(d.getTime())) continue;
        const mk = monthKeyFromDate(d);
        const existing = byMonthKey.get(mk);
        if (!existing || movementDateExpense(e).getFullYear() === dominant) {
            byMonthKey.set(mk, e);
        }
    }

    const out = [];
    for (let i = 0; i < targetCount; i++) {
        const due = new Date(anchor.getFullYear(), anchor.getMonth() + i, day, 12, 0, 0, 0);
        const mk = monthKeyFromDate(due);
        const hit = byMonthKey.get(mk);
        if (hit && movementDateExpense(hit).getFullYear() === dominant) {
            out.push({ expense: hit, synthetic: false });
        } else {
            out.push({
                expense: {
                    ...template,
                    date: calendarDayKeyFromDate(due),
                    isPaid: false,
                    is_paid: false
                },
                synthetic: true
            });
        }
    }
    return out;
}

/** Há linha fora do ano dominante ou falta mês esperado na sequência? */
export function recurrenceSeriesNeedsRepair(peers) {
    if (!Array.isArray(peers) || peers.length < 2) return false;
    const plan = reconcileRecurrenceSeriesPeersForDisplay(peers);
    if (plan.length !== peers.length) return true;
    for (const row of plan) {
        if (row.synthetic) return true;
    }
    const dominant = dominantYearFromPeers(peers);
    if (dominant == null) return false;
    return peers.some((e) => movementDateExpense(e).getFullYear() !== dominant);
}