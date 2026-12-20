/**
 * Competência externa da API canônica: month-1 … month-12 (mês civil).
 * Motores web usam month-0 … month-11 — converter somente aqui.
 */
export type CanonicalCivilPeriod = {
    /** Query normalizada: month-1 … month-12 */
    externalPeriod: string;
    /** Mês civil 1–12 */
    civilMonth: number;
    /** Índice JS 0–11 */
    monthIndex: number;
    /** Período dos seletores web existentes */
    internalPeriod: string;
};

export function parseCanonicalCivilPeriod(period: string): CanonicalCivilPeriod | null {
    const trimmed = String(period ?? '').trim();
    const m = /^month-(\d{1,2})$/.exec(trimmed);
    if (!m) return null;
    const civilMonth = parseInt(m[1], 10);
    if (!Number.isFinite(civilMonth) || civilMonth < 1 || civilMonth > 12) return null;
    const monthIndex = civilMonth - 1;
    return {
        externalPeriod: `month-${civilMonth}`,
        civilMonth,
        monthIndex,
        internalPeriod: `month-${monthIndex}`
    };
}

export function daysInCivilMonth(civilYear: number, monthIndex: number): number {
    return new Date(civilYear, monthIndex + 1, 0).getDate();
}