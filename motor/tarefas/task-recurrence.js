const LEGACY_PRESETS = ['daily', 'weekly', 'monthly', 'yearly'];
const PRESET_KEYS = ['daily', 'weekly', 'monthly', 'yearly', 'weekdays', 'custom'];
const FREQ_KEYS = ['day', 'week', 'month', 'year'];
const ANCHOR_KEYS = ['due', 'completion', 'specific'];

export function parseTaskRecurrenceRule(raw) {
    if (raw == null || raw === '' || raw === 'none') return null;
    const s = String(raw).trim();
    const legacy = s.toLowerCase();
    if (LEGACY_PRESETS.includes(legacy)) {
        return { preset: legacy, anchor: 'due' };
    }
    if (s.startsWith('{')) {
        try {
            return normalizeTaskRecurrenceRule(JSON.parse(s));
        } catch {
            return null;
        }
    }
    return null;
}

export function normalizeTaskRecurrenceRule(raw) {
    if (!raw || typeof raw !== 'object') return null;
    let preset = String(raw.preset ?? '').trim().toLowerCase();
    if (!PRESET_KEYS.includes(preset)) return null;
    const anchor = ANCHOR_KEYS.includes(String(raw.anchor ?? '').trim()) ? String(raw.anchor).trim() : 'due';
    const interval = Math.min(99, Math.max(1, Number.parseInt(String(raw.interval ?? 1), 10) || 1));
    let freq = String(raw.freq ?? '').trim().toLowerCase();
    if (preset === 'custom') {
        if (!FREQ_KEYS.includes(freq)) freq = 'week';
    } else {
        freq = preset === 'daily' ? 'day' : preset === 'weekly' || preset === 'weekdays' ? 'week' : preset === 'monthly' ? 'month' : preset === 'yearly' ? 'year' : freq;
    }
    let byWeekday = Array.isArray(raw.byWeekday) ? raw.byWeekday.map((n) => Number(n)).filter((n) => n >= 0 && n <= 6) : [];
    if (preset === 'weekdays') byWeekday = [1, 2, 3, 4, 5];
    if (preset === 'custom' && freq === 'week' && !byWeekday.length) byWeekday = [1];
    let specificDates = [];
    if (anchor === 'specific' && Array.isArray(raw.specificDates)) {
        specificDates = raw.specificDates
            .map((item) => String(item ?? '').trim().slice(0, 10))
            .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k));
        specificDates = [...new Set(specificDates)].sort();
    }
    return { preset, anchor, interval, freq, byWeekday, specificDates };
}

export function serializeTaskRecurrenceRule(rule) {
    const n = normalizeTaskRecurrenceRule(rule);
    if (!n) return null;
    if (n.preset === 'daily' && n.anchor === 'due' && n.interval === 1 && !n.byWeekday?.length) {
        return 'daily';
    }
    if (n.preset === 'weekly' && n.anchor === 'due' && n.interval === 1 && (!n.byWeekday || n.byWeekday.length <= 1)) {
        return 'weekly';
    }
    if (n.preset === 'monthly' && n.anchor === 'due' && n.interval === 1) return 'monthly';
    if (n.preset === 'yearly' && n.anchor === 'due' && n.interval === 1) return 'yearly';
    if (n.anchor !== 'due' || (n.specificDates && n.specificDates.length)) return JSON.stringify(n);
    return JSON.stringify(n);
}

/** @deprecated use parseTaskRecurrenceRule */
export function normalizeTaskRecurrence(raw) {
    return parseTaskRecurrenceRule(raw) ? serializeTaskRecurrenceRule(parseTaskRecurrenceRule(raw)) : null;
}

export function taskRecurrenceIsActive(raw) {
    return Boolean(parseTaskRecurrenceRule(raw));
}

export function taskRecurrenceLabel(raw) {
    const rule = parseTaskRecurrenceRule(raw);
    if (!rule) return 'Não repetir';
    const labels = {
        daily: 'Diariamente',
        weekly: 'Semanalmente',
        monthly: 'Mensalmente',
        yearly: 'Anualmente',
        weekdays: 'Dias úteis',
        custom: 'Personalizado'
    };
    return labels[rule.preset] ?? 'Repetir';
}