import { movementCivilDate } from '@motor/dinheiro/movement-date.js';

export const MONTH_NAMES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** Entradas/Saídas — ano civil selecionado no stepper (‹ ano ›). */
export const CIVIL_YEAR_PERIOD = 'civil-year';

/** Cofrinhos — histórico completo, sem recorte por ano. */
export const ALL_YEARS_PERIOD = 'all-years';

export function isCivilYearPeriod(period: string) {
    return period === CIVIL_YEAR_PERIOD;
}

export function isAllYearsPeriod(period: string) {
    return period === ALL_YEARS_PERIOD;
}

export function isMonthCivilPeriod(period: string) {
    return !isCivilYearPeriod(period) && !isAllYearsPeriod(period);
}

export function defaultPeriod(now = new Date()) {
    return `month-${now.getMonth()}`;
}

export function defaultCivilYear(now = new Date()) {
    return now.getFullYear();
}

/** Mês civil atual no filtro padrão (anel da coluna Parcelas). */
export function isExpenseInstallmentMonthRingMode(
    period: string,
    civilYear: number,
    now = new Date()
) {
    return (
        isMonthCivilPeriod(period) &&
        period === defaultPeriod(now) &&
        civilYear === defaultCivilYear(now)
    );
}

/** Período das pílulas de parcelas (null só em «todos os anos»). */
export function expenseInstallmentListPeriodForPills(period: string, bounds: {
    startDate: Date;
    endDate: Date;
}) {
    if (isAllYearsPeriod(period)) return null;
    return bounds;
}

export function periodFromMonthIndex(monthIndex: number) {
    const mi = Math.min(11, Math.max(0, monthIndex));
    return `month-${mi}`;
}

const CIVIL_YEAR_MIN = 1970;
const CIVIL_YEAR_MAX = 2100;

/**
 * Setas ‹ › do stepper civil: avança/recua o ano e mantém o mês ou o recorte atual.
 */
export function stepCivilYear(civilYear: number, delta: -1 | 1): number {
    const next = civilYear + delta;
    if (next < CIVIL_YEAR_MIN || next > CIVIL_YEAR_MAX) return civilYear;
    return next;
}

/**
 * Avança/recua um mês (dez → jan do ano seguinte).
 */
export function stepCivilMonth(
    period: string,
    civilYear: number,
    delta: -1 | 1,
    now = new Date()
): { period: string; year: number } {
    let monthIndex = monthIndexFromPeriod(period, now.getMonth());
    let year = civilYear;

    if (isCivilYearPeriod(period)) {
        monthIndex = delta < 0 ? 11 : 0;
        if (delta < 0) year -= 1;
    } else if (isAllYearsPeriod(period)) {
        monthIndex = now.getMonth();
        year = defaultCivilYear(now);
    }

    monthIndex += delta;
    while (monthIndex < 0) {
        monthIndex += 12;
        year -= 1;
    }
    while (monthIndex > 11) {
        monthIndex -= 12;
        year += 1;
    }

    if (year < CIVIL_YEAR_MIN || year > CIVIL_YEAR_MAX) {
        return { period, year: civilYear };
    }

    return { period: periodFromMonthIndex(monthIndex), year };
}

/** Mês usado na grade de instituições da Carteira quando o período é «ano inteiro». */
export function walletCatalogMonthIndex(period: string, civilYear: number, now = new Date()) {
    if (isCivilYearPeriod(period)) {
        return civilYear === now.getFullYear() ? now.getMonth() : 11;
    }
    const mi = monthIndexFromPeriod(period, now.getMonth());
    return mi < 0 ? now.getMonth() : mi;
}

export function monthIndexFromPeriod(period: string, fallback = new Date().getMonth()) {
    if (isCivilYearPeriod(period) || isAllYearsPeriod(period)) return -1;
    const m = /^month-(\d+)$/.exec(period || '');
    if (!m) return fallback;
    return Math.min(11, Math.max(0, parseInt(m[1], 10)));
}

export function getPeriodDateBounds(period: string, civilYear: number, now = new Date()) {
    if (isCivilYearPeriod(period)) {
        const startDate = new Date(civilYear, 0, 1);
        const endDate = new Date(civilYear, 11, 31, 23, 59, 59, 999);
        return { startDate, endDate };
    }
    const monthMatch = /^month-(\d+)$/.exec(period || '');
    if (monthMatch) {
        const mi = Math.min(11, Math.max(0, parseInt(monthMatch[1], 10)));
        const y = civilYear;
        const startDate = new Date(y, mi, 1);
        const endDate = new Date(y, mi + 1, 0, 23, 59, 59, 999);
        return { startDate, endDate };
    }
    const startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return { startDate, endDate };
}

export function movementDate(m: { date?: string | { seconds?: number } }): Date {
    const d = m.date;
    if (d == null) return new Date(NaN);
    return movementCivilDate(d);
}

export function toLocalDateInputValue(d: Date) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

/** Data inicial ao criar entrada/saída: hoje se cair no período visível, senão o 1º dia do recorte. */
export function defaultMovementFormDate(period: string, civilYear: number, now = new Date()) {
    if (isAllYearsPeriod(period)) return toLocalDateInputValue(now);
    const { startDate, endDate } = getPeriodDateBounds(period, civilYear, now);
    const t = now.getTime();
    if (t >= startDate.getTime() && t <= endDate.getTime()) return toLocalDateInputValue(now);
    return toLocalDateInputValue(startDate);
}