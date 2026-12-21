import { monthIndexFromPeriod } from '../../lib/period';

export type WebToApiPresentationQuery = {
    /** Query web (month-0…month-11) — chave de cache UI */
    webPeriod: string;
    civilYear: number;
    /** Query API (month-1…month-12) */
    apiPeriod: string;
    monthIndex: number;
    civilMonth: number;
};

/**
 * Converte período civil **web** (month-0…11) para query da API (month-1…12).
 * Retorna null fora de mês civil.
 */
export function webPeriodToPresentationApiQuery(
    webPeriod: string,
    civilYear: number,
    now = new Date()
): WebToApiPresentationQuery | null {
    const trimmed = String(webPeriod ?? '').trim();
    if (!/^month-\d{1,2}$/.test(trimmed)) return null;
    const monthIndex = monthIndexFromPeriod(trimmed, -1);
    if (monthIndex < 0 || monthIndex > 11) return null;
    const civilMonth = monthIndex + 1;
    return {
        webPeriod: `month-${monthIndex}`,
        civilYear,
        apiPeriod: `month-${civilMonth}`,
        monthIndex,
        civilMonth
    };
}

export function resolvePresentationThroughDay(
    webPeriod: string,
    civilYear: number,
    now = new Date()
): number | undefined {
    const q = webPeriodToPresentationApiQuery(webPeriod, civilYear, now);
    if (!q) return undefined;
    if (civilYear === now.getFullYear() && q.monthIndex === now.getMonth()) {
        return now.getDate();
    }
    return undefined;
}