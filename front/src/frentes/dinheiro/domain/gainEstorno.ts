import { isSplitReimbursementGain } from '@motor/dinheiro/split-net.js';
import type { Movement } from '../../../lib/types/finance';

type GainWithSynthetic = Movement & { __syntheticExpectedSplit?: boolean };

/**
 * Estorno de empréstimo descontado na folha — parte do holerite, não reembolso de divisão.
 * Única exceção que entra no extrato/caixa como entrada (pode contar com salário do dia).
 */
export function isPayrollLoanEstornoGain(m: Movement): boolean {
    if (!m || isSplitReimbursementGain(m)) return false;
    if (isGainEstornoRow(m)) return false;
    const desc = String(m.description ?? '').trim().toLowerCase();
    if (!/empr[eé]stimo/.test(desc)) return false;
    return desc.startsWith('estorno') || desc.includes('estorno');
}

/** Expectativas legadas — rateio aceito não gera mais entrada de estorno. */
export function isGainEstornoRow(m: Movement): boolean {
    if (!m) return false;
    if ((m as GainWithSynthetic).__syntheticExpectedSplit) return true;
    const desc = String(m.description ?? '').trim().toLowerCase();
    if (desc.startsWith('expectativa de estorno')) return true;
    return false;
}

/** Estorno persistido que só entra nas listas após confirmação (liquidado). */
export function gainEstornoAppearsInLists(m: Movement): boolean {
    if (!isGainEstornoRow(m)) return true;
    return m.isPaid !== false;
}