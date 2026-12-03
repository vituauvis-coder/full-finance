import { getExpenseSummaryContributionAmount } from '@motor/dinheiro/expense-summary-amount.js';
import { movementSkipsAccountCashOut } from '@motor/dinheiro/cofrinho-movement-ledger.js';
import type { Account, Movement } from './types/finance';
import { aggregateByCategory } from './treemapData';
import type { ExpenseSummarySplitOpts } from '../frentes/dinheiro/domain/expenseSummaryStats';

/** Mesma base dos cards / SOMA DO BLOCO (parcela, rateio, sem saída paga só do cofrinho). */
export function buildExpenseTreemapBlocks(
    rows: Movement[],
    accounts: Account[] = [],
    splitOpts: ExpenseSummarySplitOpts = {}
) {
    const byId = new Map(accounts.map((a) => [a.id, a]));
    const splits = splitOpts.splitRequests ?? [];
    const allEx = splitOpts.allUserExpenses ?? null;
    const monthKey = splitOpts.monthKey ?? '';
    const prepared: Movement[] = [];
    for (const t of rows) {
        if (movementSkipsAccountCashOut(t)) continue;
        const acc = t.accountId ? byId.get(t.accountId) : undefined;
        const amt = getExpenseSummaryContributionAmount(t, acc, splits, allEx, monthKey);
        if (amt <= 0) continue;
        prepared.push({ ...t, amount: amt });
    }
    return aggregateByCategory(prepared);
}
