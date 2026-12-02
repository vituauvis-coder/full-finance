import type { DayDetailItem } from '../types/cashHeatmap';

type LedgerSortable = Pick<DayDetailItem, 'kind' | 'amount' | 'rateioDirection' | 'ledgerCarryMonth' | 'pending'> & {
    day?: number;
    monthIndex?: number;
};

function flowForLedgerItem(item: LedgerSortable): 'in' | 'out' {
    if (item.ledgerCarryMonth) {
        return (Number(item.amount) || 0) >= 0 ? 'in' : 'out';
    }
    if (item.kind === 'gain') return 'in';
    if (item.kind === 'rateio' && item.rateioDirection === 'incoming') return 'in';
    return 'out';
}

/** Ordem legível no extrato: mesmo dia → saídas (confirmadas) antes, pendentes por último, depois entradas. */
export function compareExtratoLedgerItemsSameDay(a: LedgerSortable, b: LedgerSortable): number {
    const fa = flowForLedgerItem(a);
    const fb = flowForLedgerItem(b);
    if (fa !== fb) return fa === 'out' ? -1 : 1;
    const pa = a.pending ? 1 : 0;
    const pb = b.pending ? 1 : 0;
    if (pa !== pb) return pa - pb;
    return b.amount - a.amount;
}

export function compareExtratoLedgerItems(a: LedgerSortable, b: LedgerSortable): number {
    const am = a.monthIndex ?? 0;
    const bm = b.monthIndex ?? 0;
    if (am !== bm) return bm - am;
    const ad = a.day ?? 0;
    const bd = b.day ?? 0;
    if (ad !== bd) return bd - ad;
    return compareExtratoLedgerItemsSameDay(a, b);
}