import { isSplitReimbursementGain } from '@motor/dinheiro/split-net.js';
import type { Movement } from '../../../lib/types/finance';

type GainWithSynthetic = Movement & { __syntheticExpectedSplit?: boolean };

/** Entrada que conta como renda (exclui rateio recebido e expectativas sintéticas). */
export function gainCountsAsIncome(m: Movement): boolean {
    if (!m) return false;
    if (isSplitReimbursementGain(m)) return false;
    if ((m as GainWithSynthetic).__syntheticExpectedSplit) return false;
    const desc = String(m.description ?? '').trim().toLowerCase();
    if (desc.startsWith('expectativa de estorno')) return false;
    return true;
}

export function filterGainsAsIncome(rows: Movement[]): Movement[] {
    return (rows ?? []).filter(gainCountsAsIncome);
}