import { resolveGainSeriesKey } from './gain-recurrence-siblings.js';
import { isSplitReimbursementGain } from './split-net.js';

/**
 * Estorno de empréstimo descontado na folha (holerite).
 * Série tem fim — não projeta além das linhas já gravadas.
 */
export function isPayrollLoanEstornoGain(gain) {
    if (!gain || isSplitReimbursementGain(gain)) return false;
    const desc = String(gain.description ?? '').trim().toLowerCase();
    if (!/empr[eé]stimo/.test(desc)) return false;
    return desc.startsWith('estorno') || desc.includes('estorno');
}

/** Linha «Empréstimo» no holerite (desconto espelhado como entrada). Mesma série finita. */
export function isPayrollLoanDeductionGain(gain) {
    if (!gain || isSplitReimbursementGain(gain) || isPayrollLoanEstornoGain(gain)) return false;
    const cat = String(gain.category ?? '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '');
    if (cat !== 'salario') return false;
    const desc = String(gain.description ?? '').trim().toLowerCase();
    return /^empr[eé]stimo\s*[(\d]/.test(desc) || desc === 'empréstimo' || desc === 'emprestimo';
}

export function gainSeriesIsFiniteHoleriteCommitment(rows, seriesKey, fpCounts) {
    if (!seriesKey) return false;
    for (const g of rows || []) {
        const k = resolveGainSeriesKey(g, fpCounts);
        if (k !== seriesKey) continue;
        if (isPayrollLoanEstornoGain(g) || isPayrollLoanDeductionGain(g)) return true;
    }
    return false;
}