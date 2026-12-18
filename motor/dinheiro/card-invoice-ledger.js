import { isCreditCardType } from './account-type.js';
import { calendarDayKeyFromDate } from './cash-out-periods.js';
import { getExpensePerInstallmentDisplayAmount } from './credit-installments.js';
import {
    expenseLedgerDisplayDate,
    filterExpenseRowsForListPeriod,
    resolveCreditBillingDays
} from './expense-list-period.js';
import { applySplitNetToContribution } from './split-net.js';

/**
 * Faturas do mês civil — mesma base da lista Saídas (`buildExpenseInvoiceBundles`):
 * todas as linhas do cartão no período, total por cartão.
 * O dia no extrato é o vencimento do cartão. Uma cobrança em outro dia não empurra a fatura.
 *
 * @returns {Array<{ cardId: string, cardName: string, dueKey: string, dueDate: Date, amount: number, lineCount: number }>}
 */
export function listCardInvoiceBucketsForCivilMonth(
    accounts,
    expenses,
    year,
    monthIndex,
    opts = {}
) {
    const start = new Date(year, monthIndex, 1, 0, 0, 0, 0);
    const end = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999);
    const inPeriod = filterExpenseRowsForListPeriod(expenses, accounts, start, end, opts);
    const accountById = new Map((accounts || []).map((a) => [String(a.id), a]));
    const splitRequests = opts.splitRequests ?? null;
    const allExpenses = opts.allExpenses ?? expenses;
    const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const byCard = new Map();

    for (const t of inPeriod) {
        const acc = t.accountId ? accountById.get(String(t.accountId)) : undefined;
        if (!acc || !isCreditCardType(acc.type)) continue;

        let lineAmt = getExpensePerInstallmentDisplayAmount(t, acc) || Number(t.amount) || 0;
        if (splitRequests?.length) {
            lineAmt = applySplitNetToContribution(t, monthKey, lineAmt, splitRequests, allExpenses);
        }
        if (!Number.isFinite(lineAmt) || lineAmt <= 0) continue;

        const ledgerDate = expenseLedgerDisplayDate(t, acc, start, end);
        const cardId = String(acc.id);
        const prev = byCard.get(cardId) ?? {
            cardId: acc.id,
            cardName: String(acc.name ?? 'Cartão'),
            amount: 0,
            lineCount: 0,
            dueDate: null,
            dueKey: ''
        };
        prev.amount += lineAmt;
        prev.lineCount += 1;
        if (ledgerDate && !Number.isNaN(ledgerDate.getTime())) {
            if (!prev.dueDate || ledgerDate.getTime() > prev.dueDate.getTime()) {
                prev.dueDate = ledgerDate;
                prev.dueKey = calendarDayKeyFromDate(ledgerDate);
            }
        }
        byCard.set(cardId, prev);
    }

    const buckets = [];
    for (const b of byCard.values()) {
        const acc = accountById.get(String(b.cardId));
        const { dueDay } = resolveCreditBillingDays(acc);
        let dueDate = b.dueDate;
        let dueKey = b.dueKey;
        if (dueDay != null) {
            const lastDay = new Date(year, monthIndex + 1, 0).getDate();
            const day = Math.min(Math.max(1, Number(dueDay)), lastDay);
            dueDate = new Date(year, monthIndex, day, 12, 0, 0, 0);
            dueKey = calendarDayKeyFromDate(dueDate);
        }
        if (!dueDate) dueDate = new Date(year, monthIndex, 1, 12, 0, 0, 0);
        if (!dueKey) dueKey = calendarDayKeyFromDate(dueDate);
        buckets.push({
            cardId: b.cardId,
            cardName: b.cardName,
            dueKey,
            dueDate,
            amount: b.amount,
            lineCount: b.lineCount
        });
    }

    return buckets.sort(
        (a, b) => b.dueDate.getTime() - a.dueDate.getTime() || b.amount - a.amount
    );
}