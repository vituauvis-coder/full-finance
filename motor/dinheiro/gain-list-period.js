import { calendarDayKeyFromDate } from './cash-out-periods.js';
import { isPayrollLoanDeductionGain, isPayrollLoanEstornoGain } from './gain-payroll-loan.js';
import {
    gainContentFingerprint,
    gainLegacySeriesFingerprint,
    resolveGainSeriesKey
} from './gain-recurrence-siblings.js';
import { movementCivilDate, movementDateToJsDate } from './movement-date.js';

function monthOrdinal(d) {
    return d.getFullYear() * 12 + d.getMonth();
}

function monthKeyFromDate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Mesmo dia do mês que a âncora (ou `dayOfMonth`), repetindo em cada mês do intervalo. */
export function gainMonthlyOccurrenceInPeriod(anchorDate, periodStart, periodEnd, dayOfMonth) {
    const purchase = anchorDate instanceof Date ? anchorDate : movementCivilDate(anchorDate);
    if (Number.isNaN(purchase.getTime())) return null;
    const preferDay = Number.isFinite(dayOfMonth) ? Number(dayOfMonth) : purchase.getDate();
    const start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
    const baseOrd = monthOrdinal(purchase);
    const startOrd = monthOrdinal(start);
    const endOrd = monthOrdinal(end);
    if (endOrd < baseOrd) return null;
    for (let ord = Math.max(startOrd, baseOrd); ord <= endOrd; ord += 1) {
        const y = Math.floor(ord / 12);
        const m = ord % 12;
        const lastDay = new Date(y, m + 1, 0).getDate();
        const day = Math.min(preferDay, lastDay);
        const occ = new Date(y, m, day, 12, 0, 0, 0);
        if (occ >= start && occ <= end) return occ;
    }
    return null;
}

export function gainSeriesKey(gain, fingerprintPeerCount = 0) {
    const fpCounts =
        fingerprintPeerCount >= 2
            ? new Map([[gainLegacySeriesFingerprint(gain), fingerprintPeerCount]])
            : new Map();
    return resolveGainSeriesKey(gain, fpCounts);
}

export { resolveGainSeriesKey };

/**
 * @param {object[]} rows
 * @returns {Map<string, { anchor: Date, latestDate: Date, template: object, templateDay: number, monthsWithRow: Set<string> }>}
 */
export function buildGainSeriesIndex(rows) {
    const { fpCounts, contentCounts } = buildGainCountMaps(rows);
    const out = new Map();
    for (const g of rows || []) {
        const key = resolveGainListSeriesKey(g, fpCounts, contentCounts);
        if (!key) continue;
        const d = movementCivilDate(g.date);
        if (Number.isNaN(d.getTime())) continue;
        const mk = monthKeyFromDate(d);
        let meta = out.get(key);
        if (!meta) {
            meta = {
                anchor: d,
                latestDate: d,
                template: g,
                templateDay: d.getDate(),
                monthsWithRow: new Set()
            };
            out.set(key, meta);
        }
        meta.monthsWithRow.add(mk);
        if (d < meta.anchor) meta.anchor = d;
        if (d >= meta.latestDate) {
            meta.latestDate = d;
            meta.template = g;
            meta.templateDay = d.getDate();
        }
    }
    return out;
}

export function gainMatchesListPeriod(gain, seriesIndex, periodStart, periodEnd) {
    const purchase = movementDateToJsDate(gain?.date);
    if (Number.isNaN(purchase.getTime())) return false;
    const start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
    if (purchase >= start && purchase <= end) return true;

    const fpPeers = 0;
    const key = gainSeriesKey(gain, fpPeers);
    if (!key || !seriesIndex?.has(key)) return false;
    const meta = seriesIndex.get(key);
    if (String(meta.template.id) !== String(gain.id)) return false;
    return gainMonthlyOccurrenceInPeriod(meta.anchor, start, end) != null;
}

export function projectedGainRow(template, occurrence, seriesKey, monthKey) {
    const safeKey = String(seriesKey).replace(/[^\w:.-]/g, '_');
    return {
        ...template,
        id: `__gainProj__${safeKey}__${monthKey}`,
        date: calendarDayKeyFromDate(occurrence),
        isPaid: false,
        __projectedGainMonth: monthKey
    };
}

export function isProjectedGainRow(gain) {
    return String(gain?.id ?? '').startsWith('__gainProj__');
}

function gainCategoryAllowsFutureProjection(gain) {
    const raw = String(gain?.category ?? '').trim().toLowerCase();
    const c = raw.normalize('NFD').replace(/\p{M}/gu, '');
    if (c === 'salario') return true;
    if (raw === 'salário') return true;
    if (c === 'vr') return true;
    if (c === 'vale refeicao') return true;
    return false;
}

function buildGainCountMaps(rows) {
    const fpCounts = new Map();
    const contentCounts = new Map();
    for (const g of rows || []) {
        const fp = gainLegacySeriesFingerprint(g);
        if (fp) fpCounts.set(fp, (fpCounts.get(fp) || 0) + 1);
        if (gainCategoryAllowsFutureProjection(g)) {
            const c = gainContentFingerprint(g);
            if (c) contentCounts.set(c, (contentCounts.get(c) || 0) + 1);
        }
    }
    return { fpCounts, contentCounts };
}

function resolveGainListSeriesKey(gain, fpCounts, contentCounts) {
    if (gainCategoryAllowsFutureProjection(gain)) {
        const c = gainContentFingerprint(gain);
        if (c && (contentCounts.get(c) || 0) >= 3) return `content:${c}`;
    }
    return resolveGainSeriesKey(gain, fpCounts);
}

function seriesHasFiniteHolerite(rows, seriesKey, fpCounts, contentCounts) {
    for (const g of rows || []) {
        if (resolveGainListSeriesKey(g, fpCounts, contentCounts) !== seriesKey) continue;
        if (isPayrollLoanEstornoGain(g) || isPayrollLoanDeductionGain(g)) return true;
    }
    return false;
}

function payrollProjectionPreference(g) {
    const d = String(g.description ?? '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '');
    if (d.includes('mes seguinte')) return 3;
    if (d.includes('valor inteiro')) return 2;
    return 1;
}

function gainRowKeepRank(g) {
    if (isProjectedGainRow(g)) {
        return {
            projected: 1,
            paid: 0,
            t: movementCivilDate(g.date).getTime(),
            pref: payrollProjectionPreference(g)
        };
    }
    return {
        projected: 0,
        paid: g.isPaid !== false ? 1 : 0,
        t: movementCivilDate(g.date).getTime(),
        pref: 0
    };
}

function gainRowKeepsOver(a, b) {
    const ra = gainRowKeepRank(a);
    const rb = gainRowKeepRank(b);
    if (ra.projected !== rb.projected) return ra.projected < rb.projected;
    if (ra.paid !== rb.paid) return ra.paid > rb.paid;
    if (ra.t !== rb.t) return ra.t > rb.t;
    if (ra.pref !== rb.pref) return ra.pref > rb.pref;
    return (Number(a.amount) || 0) > (Number(b.amount) || 0);
}

function gainListDedupeKey(g, mk) {
    if (
        isProjectedGainRow(g) &&
        gainCategoryAllowsFutureProjection(g) &&
        !isPayrollLoanEstornoGain(g) &&
        !isPayrollLoanDeductionGain(g)
    ) {
        return [
            'proj',
            String(g.accountId ?? g.account_id ?? '').trim(),
            String(g.category ?? '').trim(),
            String(g.subcategory ?? '').trim(),
            mk
        ].join('::');
    }
    return `${gainContentFingerprint(g)}::${mk}`;
}

/** Gravado: uma linha por descrição+categoria+mês; projetado: uma por conta+categoria+mês. */
function dedupeGainListOutput(rows) {
    const by = new Map();
    const keep = [];
    for (const g of rows || []) {
        const civil = movementCivilDate(g.date);
        if (Number.isNaN(civil.getTime())) {
            keep.push(g);
            continue;
        }
        const mk = isProjectedGainRow(g)
            ? String(g.__projectedGainMonth ?? monthKeyFromDate(civil))
            : monthKeyFromDate(civil);
        if (
            gainCategoryAllowsFutureProjection(g) &&
            !isPayrollLoanEstornoGain(g) &&
            !isPayrollLoanDeductionGain(g)
        ) {
            const pk = gainListDedupeKey(g, mk);
            const prev = by.get(pk);
            if (!prev || gainRowKeepsOver(g, prev)) by.set(pk, g);
            continue;
        }
        keep.push(g);
    }
    return [...keep, ...[...by.values()]];
}

const seriesIndexByRows = new WeakMap();
const gainCountMapsByRows = new WeakMap();

function cachedGainSeriesIndex(rows) {
    const list = rows ?? [];
    let hit = seriesIndexByRows.get(list);
    if (!hit) {
        hit = buildGainSeriesIndex(list);
        seriesIndexByRows.set(list, hit);
    }
    return hit;
}

function cachedGainCountMaps(rows) {
    const list = rows ?? [];
    let hit = gainCountMapsByRows.get(list);
    if (!hit) {
        hit = buildGainCountMaps(list);
        gainCountMapsByRows.set(list, hit);
    }
    return hit;
}

export function resolveGainListBounds(periodStart, periodEnd, dateFrom, dateTo) {
    let start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    let end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (dateFrom) {
        const from = new Date(`${dateFrom}T00:00:00`);
        if (!Number.isNaN(from.getTime())) start = from;
    }
    if (dateTo) {
        const to = new Date(`${dateTo}T23:59:59.999`);
        if (!Number.isNaN(to.getTime())) end = to;
    }
    return { start, end };
}

/**
 * Entrada aparece no período: data civil ou projeção mensal de série (recurrenceGroupId / fingerprint).
 */
function appendProjectedGainsInRange(rows, start, end, seriesIndex, fpCounts, contentCounts, projectedInPeriod, out) {
    const rangeStart = movementCivilDate(start);
    const rangeEnd = movementCivilDate(end);
    for (const g of rows || []) {
        const purchase = movementCivilDate(g.date);
        if (
            !Number.isNaN(purchase.getTime()) &&
            !Number.isNaN(rangeStart.getTime()) &&
            !Number.isNaN(rangeEnd.getTime()) &&
            purchase >= rangeStart &&
            purchase <= rangeEnd
        ) {
            out.push(g);
            continue;
        }
        const key = resolveGainListSeriesKey(g, fpCounts, contentCounts);
        if (!key || !seriesIndex.has(key)) continue;
        if (seriesHasFiniteHolerite(rows, key, fpCounts, contentCounts)) continue;
        const meta = seriesIndex.get(key);
        if (String(meta.template.id) !== String(g.id)) continue;
        if (!gainCategoryAllowsFutureProjection(meta.template)) continue;
        if (meta.monthsWithRow.size < 3) continue;
        const periodStartOrd = monthOrdinal(start);
        const lastStoredOrd = monthOrdinal(meta.latestDate);
        if (periodStartOrd <= lastStoredOrd) continue;
        const occ = gainMonthlyOccurrenceInPeriod(meta.anchor, start, end, meta.templateDay);
        if (!occ) continue;
        const mk = monthKeyFromDate(occ);
        if (meta.monthsWithRow.has(mk)) continue;
        const pk = `${key}::${monthOrdinal(occ)}`;
        if (projectedInPeriod.has(pk)) continue;
        projectedInPeriod.add(pk);
        out.push(projectedGainRow(meta.template, occ, key, mk));
    }
}

export function filterGainRowsForListPeriod(rows, periodStart, periodEnd, opts = {}) {
    const { start, end } = resolveGainListBounds(periodStart, periodEnd, opts.dateFrom, opts.dateTo);
    const seriesIndex = cachedGainSeriesIndex(rows);
    const { fpCounts, contentCounts } = cachedGainCountMaps(rows);
    const projectedInPeriod = new Set();
    const out = [];
    appendProjectedGainsInRange(rows, start, end, seriesIndex, fpCounts, contentCounts, projectedInPeriod, out);
    return dedupeGainListOutput(out);
}

/** Uma passagem no índice — projeções do ano civil inteiro (gráfico anual / painel). */
export function filterGainRowsForCivilYear(rows, civilYear) {
    const y = Number(civilYear);
    if (!Number.isFinite(y)) return dedupeGainListOutput([]);
    const yearStart = new Date(y, 0, 1);
    const yearEnd = new Date(y, 11, 31, 23, 59, 59, 999);
    const seriesIndex = cachedGainSeriesIndex(rows);
    const { fpCounts, contentCounts } = cachedGainCountMaps(rows);
    const out = [];
    for (const g of rows || []) {
        const purchase = movementCivilDate(g.date);
        if (!Number.isNaN(purchase.getTime()) && purchase >= yearStart && purchase <= yearEnd) {
            out.push(g);
        }
    }
    const projectedInPeriod = new Set();
    const lastStoredOrdByKey = new Map();
    for (const [key, meta] of seriesIndex) {
        lastStoredOrdByKey.set(key, monthOrdinal(meta.latestDate));
    }
    for (const [key, meta] of seriesIndex) {
        if (seriesHasFiniteHolerite(rows, key, fpCounts, contentCounts)) continue;
        if (!gainCategoryAllowsFutureProjection(meta.template)) continue;
        if (meta.monthsWithRow.size < 3) continue;
        const lastStoredOrd = lastStoredOrdByKey.get(key) ?? monthOrdinal(meta.latestDate);
        for (let mi = 0; mi < 12; mi += 1) {
            const start = new Date(y, mi, 1);
            const end = new Date(y, mi + 1, 0, 23, 59, 59, 999);
            if (monthOrdinal(start) <= lastStoredOrd) continue;
            const occ = gainMonthlyOccurrenceInPeriod(meta.anchor, start, end, meta.templateDay);
            if (!occ) continue;
            const mk = monthKeyFromDate(occ);
            if (meta.monthsWithRow.has(mk)) continue;
            const pk = `${key}::${monthOrdinal(occ)}`;
            if (projectedInPeriod.has(pk)) continue;
            projectedInPeriod.add(pk);
            out.push(projectedGainRow(meta.template, occ, key, mk));
        }
    }
    return dedupeGainListOutput(out);
}

export function gainListDisplayLabelDate(gain, periodStart, periodEnd) {
    if (isProjectedGainRow(gain)) {
        const d = movementCivilDate(gain.date);
        return Number.isNaN(d.getTime()) ? null : d;
    }
    const start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    const seriesIndex = buildGainSeriesIndex([gain]);
    const occ = gainMonthlyOccurrenceInPeriod(movementCivilDate(gain.date), start, end);
    if (occ && gainMatchesListPeriod(gain, seriesIndex, start, end)) {
        const purchase = movementDateToJsDate(gain.date);
        if (!(purchase >= start && purchase <= end)) return occ;
    }
    const purchase = movementCivilDate(gain?.date);
    return Number.isNaN(purchase.getTime()) ? null : purchase;
}