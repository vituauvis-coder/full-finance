import { parseDayKey } from '@motor/viagens/calendar-format.js';
import { MONTH_SHORT_PT, WEEK_SHORT_PT } from '../../../lib/calendarUi';

export type TaskRecurrencePreset = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'weekdays' | 'custom';
export type TaskRecurrenceAnchor = 'due' | 'completion' | 'specific';
export type TaskRecurrenceFreq = 'day' | 'week' | 'month' | 'year';

export type TaskRecurrenceRule = {
    preset: TaskRecurrencePreset;
    anchor: TaskRecurrenceAnchor;
    interval: number;
    freq: TaskRecurrenceFreq;
    byWeekday: number[];
    /** Só quando anchor = specific */
    specificDates: string[];
};

const LEGACY = ['daily', 'weekly', 'monthly', 'yearly'] as const;

export const RECURRENCE_ANCHOR_OPTIONS: { id: TaskRecurrenceAnchor; label: string }[] = [
    { id: 'due', label: 'Por datas de vencimento' },
    { id: 'completion', label: 'Por data de conclusão' },
    { id: 'specific', label: 'Por datas específicas' }
];

export const RECURRENCE_FREQ_OPTIONS: { id: TaskRecurrenceFreq; label: string }[] = [
    { id: 'day', label: 'Dia' },
    { id: 'week', label: 'Semana' },
    { id: 'month', label: 'Mês' },
    { id: 'year', label: 'Ano' }
];

/** Segunda = 1 … Domingo = 0 (igual Date.getDay em data LifeOS). */
export const WEEKDAY_PICKER_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

const WEEKDAY_LETTER = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;

export function dayKeyWeekdayLifeOS(key: string): number {
    const d = parseDayKey(key.trim().slice(0, 10));
    if (!d) return 1;
    const name = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(d);
    const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return map[name] ?? 1;
}

export function dayKeyParts(key: string): { day: number; month: number } | null {
    const k = key.trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return null;
    const [, mo, d] = k.split('-').map(Number);
    return { day: d, month: mo - 1 };
}

export function weekdayShortPt(w: number): string {
    const safe = w >= 0 && w <= 6 ? w : 0;
    return WEEK_SHORT_PT[safe].replace('.', '').slice(0, 3).toLowerCase();
}

export function defaultRuleFromDateKey(dateKey: string): TaskRecurrenceRule {
    const w = dayKeyWeekdayLifeOS(dateKey);
    return {
        preset: 'weekly',
        anchor: 'due',
        interval: 1,
        freq: 'week',
        byWeekday: [w],
        specificDates: []
    };
}

function normalizeSpecificDates(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const out: string[] = [];
    for (const item of raw) {
        const k = String(item ?? '').trim().slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && !out.includes(k)) out.push(k);
    }
    return out.sort();
}

export function normalizeTaskRecurrenceRule(raw: unknown): TaskRecurrenceRule | null {
    if (raw == null || raw === '' || raw === 'none') return null;
    if (typeof raw === 'object' && raw !== null && 'preset' in raw) {
        return normalizeRuleObject(raw as TaskRecurrenceRule);
    }
    const s = String(raw).trim();
    if (LEGACY.includes(s as (typeof LEGACY)[number])) {
        return normalizeRuleObject({
            preset: s,
            anchor: 'due',
            interval: 1,
            freq: legacyToFreq(s),
            byWeekday: [],
            specificDates: []
        });
    }
    if (s.startsWith('{')) {
        try {
            return normalizeRuleObject(JSON.parse(s) as TaskRecurrenceRule);
        } catch {
            return null;
        }
    }
    return null;
}

function legacyToFreq(p: string): TaskRecurrenceFreq {
    if (p === 'daily') return 'day';
    if (p === 'weekly') return 'week';
    if (p === 'monthly') return 'month';
    return 'year';
}

function normalizeRuleObject(raw: Partial<TaskRecurrenceRule>): TaskRecurrenceRule | null {
    const preset = String(raw.preset ?? '').trim().toLowerCase() as TaskRecurrencePreset;
    if (!['daily', 'weekly', 'monthly', 'yearly', 'weekdays', 'custom'].includes(preset)) return null;
    const anchor = (['due', 'completion', 'specific'].includes(String(raw.anchor))
        ? raw.anchor
        : 'due') as TaskRecurrenceAnchor;
    const interval = Math.min(99, Math.max(1, Number.parseInt(String(raw.interval ?? 1), 10) || 1));
    let freq = String(raw.freq ?? '').trim().toLowerCase() as TaskRecurrenceFreq;
    if (preset === 'custom') {
        if (!['day', 'week', 'month', 'year'].includes(freq)) freq = 'week';
    } else {
        freq = legacyToFreq(preset === 'weekdays' ? 'weekly' : preset);
    }
    let byWeekday = Array.isArray(raw.byWeekday) ? raw.byWeekday.filter((n) => n >= 0 && n <= 6) : [];
    if (preset === 'weekdays') byWeekday = [1, 2, 3, 4, 5];
    const specificDates = anchor === 'specific' ? normalizeSpecificDates(raw.specificDates) : [];
    return { preset, anchor, interval, freq, byWeekday, specificDates };
}

export function serializeTaskRecurrenceRule(rule: TaskRecurrenceRule | null): string | null {
    if (!rule) return null;
    const n = normalizeRuleObject(rule);
    if (!n) return null;
    if (n.preset === 'daily' && n.anchor === 'due' && n.interval === 1 && !n.byWeekday.length) return 'daily';
    if (n.preset === 'weekly' && n.anchor === 'due' && n.interval === 1 && n.byWeekday.length <= 1) return 'weekly';
    if (n.preset === 'monthly' && n.anchor === 'due' && n.interval === 1) return 'monthly';
    if (n.preset === 'yearly' && n.anchor === 'due' && n.interval === 1) return 'yearly';
    if (n.anchor !== 'due' || n.specificDates.length) return JSON.stringify(n);
    return JSON.stringify(n);
}

/** @deprecated */
export function normalizeTaskRecurrence(raw: unknown): TaskRecurrencePreset | '' {
    const rule = normalizeTaskRecurrenceRule(raw);
    if (!rule) return '';
    if (['daily', 'weekly', 'monthly', 'yearly'].includes(rule.preset)) return rule.preset;
    return '';
}

export type RecurrencePresetOption = {
    id: TaskRecurrencePreset | '';
    label: string;
    hint?: string;
    rule: TaskRecurrenceRule | null;
};

export function buildRecurrencePresetOptions(dateKey: string): RecurrencePresetOption[] {
    const w = dayKeyWeekdayLifeOS(dateKey);
    const parts = dayKeyParts(dateKey);
    const ws = weekdayShortPt(w);
    const dom = parts?.day ?? 1;
    const mo = parts?.month ?? 0;
    const monthLabel = MONTH_SHORT_PT[mo]?.toLowerCase() ?? 'dez';

    const base = (preset: TaskRecurrencePreset, extra: Partial<TaskRecurrenceRule> = {}): TaskRecurrenceRule => ({
        preset,
        anchor: 'due',
        interval: 1,
        freq: legacyToFreq(preset === 'weekdays' ? 'weekly' : preset === 'custom' ? 'week' : preset),
        byWeekday: preset === 'weekly' ? [w] : preset === 'weekdays' ? [1, 2, 3, 4, 5] : [],
        specificDates: [],
        ...extra
    });

    return [
        { id: 'daily', label: 'Diariamente', rule: base('daily') },
        { id: 'weekly', label: 'Semanal', hint: `(${ws}.)`, rule: base('weekly', { byWeekday: [w] }) },
        { id: 'monthly', label: 'Mensal', hint: `(${dom}º)`, rule: base('monthly') },
        { id: 'yearly', label: 'Anualmente', hint: `(${dom} de ${monthLabel}.)`, rule: base('yearly') },
        { id: 'weekdays', label: 'Todos os dias úteis', hint: '(Seg – Sex)', rule: base('weekdays') },
        { id: 'custom', label: 'Personalizado', rule: null }
    ];
}

export function rulesMatch(a: TaskRecurrenceRule | null, b: TaskRecurrenceRule | null): boolean {
    if (!a && !b) return true;
    if (!a || !b) return false;
    return serializeTaskRecurrenceRule(a) === serializeTaskRecurrenceRule(b);
}

export function presetOptionMatches(option: RecurrencePresetOption, current: TaskRecurrenceRule | null): boolean {
    if (!current) return option.id === '';
    if (option.id === 'custom') return current.preset === 'custom';
    if (option.id !== current.preset) return false;
    if (option.id === 'weekly' && current.preset === 'weekly' && !current.byWeekday?.length) return true;
    return rulesMatch(option.rule, current);
}

export function taskRecurrenceLabel(rule: TaskRecurrenceRule | string | null | undefined, dateKey?: string): string {
    const parsed = typeof rule === 'string' || rule == null ? normalizeTaskRecurrenceRule(rule) : rule;
    if (!parsed) return 'Não repetir';
    if (parsed.preset === 'custom') {
        if (parsed.anchor === 'specific') {
            const n = parsed.specificDates.length;
            return n ? `${n} data${n > 1 ? 's' : ''} fixa${n > 1 ? 's' : ''}` : 'Datas específicas';
        }
        const n = parsed.interval > 1 ? parsed.interval : '';
        const unit = RECURRENCE_FREQ_OPTIONS.find((o) => o.id === parsed.freq)?.label?.toLowerCase() ?? '';
        const interval = n ? `A cada ${n} ${unit}${n > 1 ? 's' : ''}` : 'Personalizado';
        return parsed.anchor === 'completion' ? `Após concluir · ${interval}` : interval;
    }
    const key = dateKey ?? '';
    const opt = key ? buildRecurrencePresetOptions(key).find((o) => o.id === parsed.preset) : null;
    if (opt) return opt.hint ? `${opt.label} ${opt.hint}` : opt.label;
    const fallback: Record<TaskRecurrencePreset, string> = {
        daily: 'Diariamente',
        weekly: 'Semanalmente',
        monthly: 'Mensalmente',
        yearly: 'Anualmente',
        weekdays: 'Dias úteis',
        custom: 'Personalizado'
    };
    return fallback[parsed.preset];
}

export function weekdayPickerLetter(dow: number): string {
    const idx = WEEKDAY_PICKER_ORDER.indexOf(dow as (typeof WEEKDAY_PICKER_ORDER)[number]);
    if (idx >= 0) return WEEKDAY_LETTER[idx];
    return '?';
}