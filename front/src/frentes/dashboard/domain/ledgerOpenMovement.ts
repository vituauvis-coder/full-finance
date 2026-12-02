import type { Movement } from '../../../lib/types/finance';
import type { DayDetailItem } from '../types/cashHeatmap';

function bareId(itemId: string): string {
    return itemId.includes(':') ? itemId.split(':').slice(1).join(':') : itemId;
}

export function ledgerItemIsEditable(item: DayDetailItem): boolean {
    if (item.ledgerCarryMonth) return false;
    if (item.rateioPendente || item.kind === 'rateio' || item.kind === 'invoice') return false;
    return item.kind === 'gain' || item.kind === 'expense';
}

export function resolveMovementFromLedgerItem(
    item: DayDetailItem,
    expenses: Movement[],
    gains: Movement[]
): Movement | null {
    const bare = bareId(item.id);
    if (item.kind === 'gain') {
        if (!bare.startsWith('gain-')) return null;
        const id = bare.slice(5);
        return gains.find((g) => String(g.id) === id) ?? null;
    }
    if (item.kind === 'expense') {
        if (!bare.startsWith('exp-')) return null;
        const id = bare.slice(4);
        const baseId = id.includes('::inst-') ? id.split('::inst-')[0] : id;
        return expenses.find((e) => String(e.id) === baseId) ?? null;
    }
    return null;
}