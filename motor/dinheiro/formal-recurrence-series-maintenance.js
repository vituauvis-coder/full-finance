import { movementCivilDate } from './movement-date.js';

function normalizeDescKey(expense) {
    return String(expense?.description ?? '').trim().toLowerCase();
}

export function installmentCountFromRow(row) {
    return Math.max(1, parseInt(String(row?.installmentCount ?? row?.installment_count ?? '1'), 10) || 1);
}

export function civilMonthOrdinalFromDate(raw) {
    const d = movementCivilDate(raw);
    if (Number.isNaN(d.getTime())) return NaN;
    return d.getFullYear() * 12 + d.getMonth();
}

export function civilMonthOrdinalFromParts(year, monthIndex) {
    return year * 12 + monthIndex;
}

export function yearMonthFromOrdinal(ord) {
    return { year: Math.floor(ord / 12), monthIndex: ord % 12 };
}

/**
 * Série formal: uma linha por competência no `recurrence_group_id`, sem contrato N× na própria linha
 * e sem recorrência infinita (`recurring_monthly`).
 */
export function isFormalMonthlySeriesMember(row) {
    const gid = row?.recurrenceGroupId ?? row?.recurrence_group_id;
    if (gid == null || !String(gid).trim()) return false;
    if (installmentCountFromRow(row) >= 2) return false;
    if (row?.recurringMonthly === true || row?.recurring_monthly === true) return false;
    return true;
}

function accountIdFromRow(row) {
    return String(row?.accountId ?? row?.account_id ?? '').trim();
}

/**
 * Contrato parcelado total (sombra): `installment_count` ≥ 2, sem grupo, mesma conta e descrição.
 */
export function findShadowInstallmentContract(allRows, peers) {
    if (!Array.isArray(peers) || peers.length < 1) return null;
    const template = [...peers].sort(
        (a, b) => movementCivilDate(a.date).getTime() - movementCivilDate(b.date).getTime()
    )[0];
    const key = normalizeDescKey(template);
    const acc = accountIdFromRow(template);
    if (!key) return null;

    const peerMonthly = Number(template.amount) || 0;
    let best = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const row of allRows ?? []) {
        const n = installmentCountFromRow(row);
        if (n < 2) continue;
        const gid = row?.recurrenceGroupId ?? row?.recurrence_group_id;
        if (gid != null && String(gid).trim()) continue;
        if (normalizeDescKey(row) !== key) continue;
        if (acc && accountIdFromRow(row) !== acc) continue;
        const shadowMonthly = (Number(row.amount) || 0) / n;
        const tol = Math.max(0.05, peerMonthly * 0.005);
        const monthlyDelta = peerMonthly <= 0 ? 0 : Math.abs(shadowMonthly - peerMonthly);
        if (peerMonthly > 0 && monthlyDelta > tol) continue;
        const startShadow = movementCivilDate(row.date);
        const startPeer = movementCivilDate(template.date);
        const sameStartMonth =
            !Number.isNaN(startShadow.getTime()) &&
            !Number.isNaN(startPeer.getTime()) &&
            startShadow.getFullYear() === startPeer.getFullYear() &&
            startShadow.getMonth() === startPeer.getMonth();
        const score = monthlyDelta * 1_000_000 + n + (sameStartMonth ? 0 : 0.25);
        if (score < bestScore) {
            bestScore = score;
            best = row;
        }
    }
    return best;
}

/** Classificação para manutenção / homologação (sem efeito colateral). */
export function classifyFormalRecurrenceSeries(peers, allRows) {
    if (!Array.isArray(peers) || peers.length < 2) return { kind: 'insufficient_peers' };
    if (peers.some((p) => p?.recurringMonthly || p?.recurring_monthly)) {
        return { kind: 'infinite_recurring_flag_on_formal_group' };
    }
    const shadow = findShadowInstallmentContract(allRows, peers);
    const bounds = computeFormalSeriesBounds(peers, allRows);
    if (shadow) {
        return {
            kind: 'finite_with_shadow_contract',
            installmentCount: installmentCountFromRow(shadow),
            contractEndOrd: bounds.contractEndOrd
        };
    }
    return { kind: 'finite_implicit_last_month', contractEndOrd: bounds.contractEndOrd };
}

export function formalSeriesAnchorDay(peers) {
    const sorted = [...peers].sort(
        (a, b) => movementCivilDate(a.date).getTime() - movementCivilDate(b.date).getTime()
    );
    const first = movementCivilDate(sorted[0]?.date);
    return Number.isNaN(first.getTime()) ? 1 : first.getDate();
}

/**
 * @returns {{ startOrd: number, contractEndOrd: number, anchorDay: number, shadow: object | null }}
 */
export function computeFormalSeriesBounds(peers, allRows) {
    const sorted = [...peers].sort(
        (a, b) => movementCivilDate(a.date).getTime() - movementCivilDate(b.date).getTime()
    );
    const startOrd = civilMonthOrdinalFromDate(sorted[0]?.date);
    const lastPeerOrd = civilMonthOrdinalFromDate(sorted[sorted.length - 1]?.date);
    const shadow = findShadowInstallmentContract(allRows, peers);
    let contractEndOrd;
    if (shadow) {
        const n = installmentCountFromRow(shadow);
        contractEndOrd = startOrd + n - 1;
    } else {
        /** Sem sombra: não estender além do último mês já materializado (série finita implícita). */
        contractEndOrd = lastPeerOrd;
    }
    return {
        startOrd,
        contractEndOrd,
        anchorDay: formalSeriesAnchorDay(peers),
        shadow
    };
}

/**
 * Meses civis que faltam na série e podem ser criados pela manutenção.
 * @returns {Array<{ ord: number, year: number, monthIndex: number, anchorDay: number }>}
 */
export function planFormalSeriesMonthsToMaterialize(peers, allRows, now = new Date()) {
    if (!Array.isArray(peers) || peers.length < 2) return [];
    const curOrd = now.getFullYear() * 12 + now.getMonth();
    const { startOrd, contractEndOrd, anchorDay } = computeFormalSeriesBounds(peers, allRows);
    if (!Number.isFinite(startOrd) || !Number.isFinite(contractEndOrd)) return [];

    const targetEndOrd = Math.min(curOrd, contractEndOrd);
    const existing = new Set(
        peers
            .map((p) => civilMonthOrdinalFromDate(p.date))
            .filter((ord) => Number.isFinite(ord))
    );

    const plan = [];
    for (let ord = startOrd; ord <= targetEndOrd; ord += 1) {
        if (existing.has(ord)) continue;
        const { year, monthIndex } = yearMonthFromOrdinal(ord);
        plan.push({ ord, year, monthIndex, anchorDay });
    }
    return plan;
}

export function civilDateAtAnchorDay(year, monthIndex, anchorDay) {
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    const day = Math.min(Math.max(1, anchorDay), lastDay);
    return new Date(year, monthIndex, day, 12, 0, 0, 0);
}