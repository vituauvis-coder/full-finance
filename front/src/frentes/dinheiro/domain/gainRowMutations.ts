import { isProjectedGainRow } from '@motor/dinheiro/gain-list-period.js';
import type { FinanceData, Movement } from '../../../lib/types/finance';

type GainWithSynthetic = Movement & { __syntheticExpectedSplit?: boolean };

/** Pode editar/excluir na API (não projeção nem expectativa de rateio). */
export function isPersistedGainRow(m: Movement): boolean {
    const id = String(m?.id ?? '').trim();
    if (!id || id.startsWith('__')) return false;
    if (isProjectedGainRow(m)) return false;
    if ((m as GainWithSynthetic).__syntheticExpectedSplit) return false;
    return true;
}

export function resolveStoredGain(data: FinanceData, row: Movement): Movement {
    const stored = data.userGains.find((g) => String(g.id) === String(row.id));
    return stored ?? row;
}