/**
 * Datas civis no contrato canônico — sempre via motor (movementCivilDate).
 * Evita String(date).slice e `[object Object]` no JSON.
 */
import { calendarDayKeyFromDate } from '@motor/dinheiro/cash-out-periods.js';
import { movementCivilDate } from '@motor/dinheiro/movement-date.js';

export type CanonicalCivilDay = {
    /** YYYY-MM-DD ou null se indisponível */
    iso: string | null;
    dataAvailable: boolean;
};

export function movementCivilDayFromField(dateField: unknown): CanonicalCivilDay {
    const civil = movementCivilDate(dateField as Parameters<typeof movementCivilDate>[0]);
    if (Number.isNaN(civil.getTime())) {
        return { iso: null, dataAvailable: false };
    }
    return { iso: calendarDayKeyFromDate(civil), dataAvailable: true };
}

export function civilDayFromDate(d: Date | null | undefined): CanonicalCivilDay {
    if (!d || Number.isNaN(d.getTime())) return { iso: null, dataAvailable: false };
    return { iso: calendarDayKeyFromDate(d), dataAvailable: true };
}

export type CanonicalSettlementDetail = {
    /** Pagamento/recebimento registrado (cashOutPaidOn, data do movimento em entradas). */
    effective: string | null;
    /** Referência derivada (ex. vencimento) — não é liquidação efetiva. */
    derived: string | null;
    effectiveDataAvailable: boolean;
    derivedDataAvailable: boolean;
};

export function emptySettlementDetail(): CanonicalSettlementDetail {
    return {
        effective: null,
        derived: null,
        effectiveDataAvailable: false,
        derivedDataAvailable: false
    };
}