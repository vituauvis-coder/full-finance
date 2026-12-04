import { isSplitReimbursementGain } from '@motor/dinheiro/split-net.js';
import { movementDate } from '../../../lib/period';
import type { Movement } from '../../../lib/types/finance';
import { isGainEstornoRow, isPayrollLoanEstornoGain } from '../../dinheiro/domain/gainEstorno';
import { gainCountsAsIncome } from '../../dinheiro/domain/gainIncome';

export type PayrollLoanSettlementContext = {
    userGains?: Movement[];
};

/** Estorno no mesmo holerite (ex.: empréstimo) — conta no caixa se o salário do dia já está recebido. */
export function gainSettledInCashAccount(
    gain: Movement,
    data: PayrollLoanSettlementContext,
    year: number,
    monthIndex: number,
    day: number
): boolean {
    if (isGainEstornoRow(gain)) return gain.isPaid !== false;
    if (gain.isPaid === true) return true;
    if (gain.isPaid === false) {
        if (isPayrollLoanEstornoGain(gain)) {
            return (data.userGains ?? []).some((g) => {
                if (String(g.id) === String(gain.id)) return false;
                if (isPayrollLoanEstornoGain(g)) return false;
                if (!gainCountsAsIncome(g)) return false;
                if (g.isPaid === false) return false;
                if (String(g.accountId ?? '') !== String(gain.accountId ?? '')) return false;
                const gd = movementDate(g);
                return gd.getFullYear() === year && gd.getMonth() === monthIndex && gd.getDate() === day;
            });
        }
        return false;
    }
    if (isSplitReimbursementGain(gain)) return false;
    return gainCountsAsIncome(gain);
}

/** Saída espelho do empréstimo no holerite — liquida junto com o estorno no mesmo dia/conta. */
export function payrollLoanExpenseSettledWithEstorno(
    expense: Movement,
    data: PayrollLoanSettlementContext,
    year: number,
    monthIndex: number,
    day: number
): boolean {
    const desc = String(expense.description ?? '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '');
    if (!/emprestimo/.test(desc) || desc.startsWith('estorno')) return false;
    const accountId = expense.accountId != null ? String(expense.accountId) : '';
    if (!accountId) return false;
    return (data.userGains ?? []).some((g) => {
        if (!isPayrollLoanEstornoGain(g)) return false;
        if (String(g.accountId ?? '') !== accountId) return false;
        const gd = movementDate(g);
        if (gd.getFullYear() !== year || gd.getMonth() !== monthIndex || gd.getDate() !== day) return false;
        return gainSettledInCashAccount(g, data, year, monthIndex, day);
    });
}