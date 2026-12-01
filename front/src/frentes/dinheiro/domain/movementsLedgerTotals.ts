import { expenseListDisplayAmount } from '../../../lib/filterExpensesInPeriod';
import type { Account, Movement } from '../../../lib/types/finance';

export function sumExpenseLedgerRows(rows: Movement[], accounts: Account[]): number {
    const byId = new Map(accounts.map((a) => [a.id, a]));
    return rows.reduce((acc, m) => {
        const account = m.accountId ? byId.get(m.accountId) : undefined;
        return acc + expenseListDisplayAmount(m, account);
    }, 0);
}

export function sumGainLedgerRows(rows: Movement[]): number {
    return rows.reduce((acc, m) => acc + Math.abs(Number(m.amount) || 0), 0);
}