import { parseCanonicalCivilPeriod, daysInCivilMonth } from '../presentation/canonicalPeriod';

export type BuildFinanceWalletReadParams = {
    period: string;
    civilYear: number;
    throughDay?: number;
    now?: Date;
};

export function parseWalletReadCivilYear(raw: unknown, fallbackYear: number): number {
    const y = raw == null || raw === '' ? fallbackYear : parseInt(String(raw), 10);
    if (!Number.isFinite(y) || y < 1970 || y > 2100) {
        throw new Error('civilYear inválido');
    }
    return y;
}

export function parseWalletReadPeriod(raw: unknown): ReturnType<typeof parseCanonicalCivilPeriod> {
    const civil = parseCanonicalCivilPeriod(String(raw ?? '').trim());
    if (!civil) {
        throw new Error('period inválido (use month-N, N 1–12)');
    }
    return civil;
}

export function parseWalletReadThroughDay(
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
    return Math.min(d, maxDay);
}