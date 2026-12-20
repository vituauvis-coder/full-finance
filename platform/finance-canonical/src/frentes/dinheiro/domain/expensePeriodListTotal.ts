import { filterExpensesInPeriod } from '../../../lib/filterExpensesInPeriod';
import type { Account, Movement, SplitBundle } from '../../../lib/types/finance';
import { acceptedOutgoingSplits } from '../../dashboard/domain/splitRequestsForBalance';
import { aggregateExpenseTotals, civilMonthKey } from './expenseSummaryStats';

/** Filtros pagas/não pagas — canônico usa padrão web (ambos). Chips persistidos só no browser (ver front/src). */
export function expenseListPaymentStatus(): Set<'paid' | 'unpaid'> {
    return new Set(['paid', 'unpaid']);
}

/**
 * Total de saídas igual ao card do módulo Saídas: mês da fatura no cartão,
 * valor da parcela no mês e rateios aceitos.
 */
export function totalExpensesMatchingSaidasList(
    expenses: Movement[],
    accounts: Account[],
    period: string,
    civilYear: number,
    splitBundle: SplitBundle | undefined,
    paymentStatus?: Set<'paid' | 'unpaid'>
): number {
    const status = paymentStatus ?? expenseListPaymentStatus();
    const rows = filterExpensesInPeriod(expenses, accounts, period, civilYear, { paymentStatus: status });
    const monthKey = civilMonthKey(period, civilYear) ?? '';
    const splits = acceptedOutgoingSplits(splitBundle);
    return aggregateExpenseTotals(rows, accounts, {
        splitRequests: splits,
        allUserExpenses: expenses,
        monthKey
    }).total;
}