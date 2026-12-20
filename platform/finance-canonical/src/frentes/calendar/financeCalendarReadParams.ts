import { CIVIL_YEAR_PERIOD, isCivilYearPeriod } from '../../lib/period';
import { daysInCivilMonth, parseCanonicalCivilPeriod } from '../presentation/canonicalPeriod';

export const CALENDAR_DEFAULT_SEMANTICS = 'cashFlow' as const;
export type CalendarReadSemantics = 'cashFlow' | 'cashSaldo' | 'extrato';
export type CalendarReadView = 'month' | 'year';

export function parseCalendarCivilYear(raw: unknown, fallbackYear: number): number {
    const y = raw == null || raw === '' ? fallbackYear : parseInt(String(raw), 10);
    if (!Number.isFinite(y) || y < 1970 || y > 2100) {
        throw new Error('civilYear inválido');
    }
    return y;
}

/** `month-1` … `month-12` ou `civil-year` (grade anual no heatmap web). */
export function parseCalendarPeriod(raw: unknown): { externalPeriod: string; civilMonth?: number; monthIndex?: number } {
    const trimmed = String(raw ?? '').trim();
    if (isCivilYearPeriod(trimmed) || trimmed === 'year') {
        return { externalPeriod: CIVIL_YEAR_PERIOD };
    }
    const civil = parseCanonicalCivilPeriod(trimmed);
    if (!civil) {
        throw new Error('period inválido (use month-N ou civil-year)');
    }
    return {
        externalPeriod: civil.externalPeriod,
        civilMonth: civil.civilMonth,
        monthIndex: civil.monthIndex
    };
}

export function parseCalendarThroughDay(
    raw: unknown,
    civilYear: number,
    monthIndex: number,
    now = new Date()
): number {
    if (raw == null || raw === '') {
        const daysInMonth = daysInCivilMonth(civilYear, monthIndex);
        if (civilYear === now.getFullYear() && monthIndex === now.getMonth()) {
            return Math.min(Math.max(1, now.getDate()), daysInMonth);
        }
        return daysInMonth;
    }
    const d = parseInt(String(raw), 10);
    if (!Number.isFinite(d) || d < 1 || d > 31) {
        throw new Error('throughDay inválido');
    }
    const maxDay = daysInCivilMonth(civilYear, monthIndex);
    if (d > maxDay) {
        throw new Error('throughDay fora do mês');
    }
    return d;
}

export function parseCalendarView(raw: unknown): CalendarReadView {
    const v = String(raw ?? 'month').trim().toLowerCase();
    if (v === 'month' || v === 'year') return v;
    throw new Error('view inválido (month | year)');
}

export function parseCalendarDetailDay(
    raw: unknown,
    civilYear: number,
    monthIndex: number
): number | undefined {
    if (raw == null || raw === '') return undefined;
    const d = parseInt(String(raw), 10);
    if (!Number.isFinite(d) || d < 1 || d > 31) {
        throw new Error('detailDay inválido');
    }
    const maxDay = daysInCivilMonth(civilYear, monthIndex);
    if (d > maxDay) {
        throw new Error('detailDay fora do mês');
    }
    return d;
}

export function parseCalendarSemantics(raw: unknown): CalendarReadSemantics {
    const s = String(raw ?? CALENDAR_DEFAULT_SEMANTICS).trim();
    if (s === 'cashFlow' || s === 'cashSaldo' || s === 'extrato') return s;
    throw new Error('semantics inválido (cashFlow | cashSaldo | extrato)');
}

export type CalendarLedgerScope = 'day' | 'month' | 'year';

export function parseCalendarIncludeLedger(raw: unknown): boolean {
    if (raw == null || raw === '') return false;
    const s = String(raw).trim().toLowerCase();
    return s === '1' || s === 'true' || s === 'yes';
}

export function parseCalendarLedgerScope(raw: unknown): CalendarLedgerScope {
    const s = String(raw ?? 'month').trim().toLowerCase();
    if (s === 'day' || s === 'month' || s === 'year') return s;
    throw new Error('ledgerScope inválido (day | month | year)');
}

export function parseCalendarLedgerDay(
    raw: unknown,
    civilYear: number,
    monthIndex: number
): number | undefined {
    if (raw == null || raw === '') return undefined;
    return parseCalendarDetailDay(raw, civilYear, monthIndex);
}