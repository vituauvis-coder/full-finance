/**
 * Competência e prazo civil de Cofrinhos — não confundir com `movementCivilDate` (movimentações).
 * Prefixo calendário `YYYY-MM-DD` vale independente de sufixo `T…Z` e de TZ do processo.
 */

function pad2(n) {
    return String(n).padStart(2, '0');
}

function isoFromParts(y, m, d) {
    const year = Number(y);
    const month = Number(m);
    const day = Number(d);
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** @returns {string | null} `YYYY-MM-DD` */
export function cofrinhoCivilDateIso(raw) {
    if (raw == null || raw === '') return null;

    if (typeof raw === 'string') {
        const s = raw.trim();
        const cal = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (cal) return isoFromParts(cal[1], cal[2], cal[3]);
        const ym = s.match(/^(\d{4})-(\d{2})$/);
        if (ym) return isoFromParts(ym[1], ym[2], '01');
    }

    if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
        const utcMidnight =
            raw.getUTCHours() === 0 &&
            raw.getUTCMinutes() === 0 &&
            raw.getUTCSeconds() === 0 &&
            raw.getUTCMilliseconds() === 0;
        if (utcMidnight) {
            return isoFromParts(raw.getUTCFullYear(), raw.getUTCMonth() + 1, raw.getUTCDate());
        }
        return isoFromParts(raw.getFullYear(), raw.getMonth() + 1, raw.getDate());
    }

    if (typeof raw === 'object' && raw.seconds != null) {
        const d = new Date(Number(raw.seconds) * 1000);
        if (Number.isNaN(d.getTime())) return null;
        return isoFromParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }

    return null;
}

/** @returns {string} `YYYY-MM` */
export function cofrinhoCivilYearMonth(raw) {
    const iso = cofrinhoCivilDateIso(raw);
    return iso ? iso.slice(0, 7) : '';
}