export function parseCashOutConfirmedPeriods(expense) {
    const raw = expense?.cashOutConfirmedPeriods;
    if (raw == null || raw === '') return new Set();
    try {
        const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!Array.isArray(arr)) return new Set();
        return new Set(arr.map((x) => String(x).trim()).filter(Boolean));
    } catch {
        return new Set();
    }
}

export function monthKeyFromDate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function calendarDayKeyFromDate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function isPeriodConfirmedForDebit(confirmedSet, date) {
    if (!confirmedSet?.size) return false;
    if (Number.isNaN(date.getTime())) return false;
    return confirmedSet.has(calendarDayKeyFromDate(date)) || confirmedSet.has(monthKeyFromDate(date));
}

/** Mapa vencimento (YYYY-MM-DD) → dia civil em que o débito entrou no extrato (pagamento antecipado). */
export function parseCashOutPaidOnByPeriod(expense) {
    const raw = expense?.cashOutPaidOn ?? expense?.cash_out_paid_on;
    if (raw == null || raw === '') return new Map();
    try {
        const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return new Map();
        const out = new Map();
        for (const [k, v] of Object.entries(obj)) {
            const dk = String(k ?? '').trim();
            const pv = String(v ?? '').trim();
            if (dk && pv) out.set(dk, pv);
        }
        return out;
    } catch {
        return new Map();
    }
}

export function mergeCashOutPaidOn(existingRaw, periodKey, paidOnDayKey) {
    const pk = String(periodKey ?? '').trim();
    const on = String(paidOnDayKey ?? '').trim();
    let base = {};
    if (existingRaw != null && existingRaw !== '') {
        try {
            const parsed = typeof existingRaw === 'string' ? JSON.parse(existingRaw) : existingRaw;
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) base = { ...parsed };
        } catch {
            base = {};
        }
    }
    if (pk && on) base[pk] = on;
    return JSON.stringify(base);
}

/** Tira do mapa de pagamento antecipado o vencimento desmarcado (dia e mês). */
export function removeCashOutPaidOnKeys(expenseOrRaw, keys) {
    const remove = new Set();
    for (const k of keys || []) {
        const s = String(k ?? '').trim();
        if (!s) continue;
        remove.add(s);
        if (/^\d{4}-\d{2}/.test(s)) remove.add(s.slice(0, 7));
    }
    const source =
        expenseOrRaw &&
        typeof expenseOrRaw === 'object' &&
        !Array.isArray(expenseOrRaw) &&
        (expenseOrRaw.cashOutPaidOn != null || expenseOrRaw.cash_out_paid_on != null)
            ? expenseOrRaw
            : { cashOutPaidOn: expenseOrRaw };
    const map = parseCashOutPaidOnByPeriod(source);
    const out = {};
    for (const [k, v] of map.entries()) {
        if (remove.has(k)) continue;
        if (k.length >= 7 && remove.has(k.slice(0, 7))) continue;
        out[k] = v;
    }
    return JSON.stringify(out);
}

/**
 * Mantém/normaliza chaves de `cashOutConfirmedPeriods` para o cronograma atual.
 * Aceita YYYY-MM-DD ou YYYY-MM (legado / confirmação antecipada) e mapeia para o
 * dia de vencimento canónico de cada parcela — evita sumir tags pagas ao editar.
 *
 * @param {Iterable<string>|null|undefined} keys
 * @param {Date[]} dues
 * @returns {string[]}
 */
export function normalizePaidPeriodKeysToDues(keys, dues) {
    if (!dues?.length) return [];
    const dayKeys = dues.map((d) => calendarDayKeyFromDate(d));
    const daySet = new Set(dayKeys);
    const monthToDay = new Map();
    for (const d of dues) {
        const mk = monthKeyFromDate(d);
        if (!monthToDay.has(mk)) monthToDay.set(mk, calendarDayKeyFromDate(d));
    }
    const out = new Set();
    for (const raw of keys || []) {
        const k = String(raw ?? '').trim();
        if (!k) continue;
        if (daySet.has(k)) {
            out.add(k);
            continue;
        }
        if (/^\d{4}-\d{2}$/.test(k) && monthToDay.has(k)) {
            out.add(monthToDay.get(k));
            continue;
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
            const mk = k.slice(0, 7);
            if (monthToDay.has(mk)) out.add(monthToDay.get(mk));
        }
    }
    return [...out];
}