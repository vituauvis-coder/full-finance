import { isCreditCardType } from './account-type.js';
import { isLoanExpense } from './loan-expense.js';

export function expenseContractInstallmentCount(expense) {
    return Math.max(1, parseInt(String(expense?.installmentCount ?? expense?.installment_count ?? '1'), 10) || 1);
}

/**
 * Compromisso mensal com fim claro: empréstimo ou contrato com N parcelas em conta (ex. PUC),
 * fora do cartão de crédito (fatura parcelada fica em Faturas).
 */
export function expenseIsFiniteFixedCommitment(expense, account) {
    if (!expense || !account || isCreditCardType(account.type)) return false;
    if (isLoanExpense(expense)) return true;
    return expenseContractInstallmentCount(expense) >= 2;
}