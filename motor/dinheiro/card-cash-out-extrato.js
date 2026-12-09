import { isCreditCardType } from './account-type.js';
import { calendarDayKeyFromDate } from './cash-out-periods.js';
import {
    cashOutExtratoDebitDate,
    creditCardAssinaturaEffectiveInstallmentCount,
    getDueDatesForExpenseListPeriod,
    getExpensePerInstallmentDisplayAmount,
    getInstallmentDueDates
} from './credit-installments.js';
import { expenseListDisplayDueDate, filterExpenseRowsForListPeriod } from './expense-list-period.js';
import { movementDateToJsDate } from './movement-date.js';
import { applySplitNetToContribution } from './split-net.js';

function parseCardDay(value) {
    if (value == null || value === '') return undefined;
    const n = typeof value === 'number' && Number.isFinite(value) ? value : parseInt(String(value).trim(), 10);
    if (!Number.isFinite(n) || n < 1 || n > 31) return undefined;
    return n;
}

function sameCalendarDay(a, b) {
    return (
        a.getFullYear() === b.getFullYear() &&
        a.getMonth() === b.getMonth() &&
        a.getDate() === b.getDate()
    );
}

function dueDatesForCardExpense(expense, card, now, userProfile, listPeriod) {
    let dues = getDueDatesForExpenseListPeriod(expense, card, now, userProfile, listPeriod);
    if (dues.length) return dues;
    const start = listPeriod.startDate;
    const end = listPeriod.endDate;
    const single = expenseListDisplayDueDate(expense, card, start, end);
    if (single && !Number.isNaN(single.getTime())) return [single];
    const closeDay = card.closeDay ?? card.closingDay;
    const dueDay = card.dueDay ?? card.dueDate;
    if (parseCardDay(dueDay) == null) return [];
    const n = creditCardAssinaturaEffectiveInstallmentCount(expense, card);
    const purchase = movementDateToJsDate(expense.date);
    if (Number.isNaN(purchase.getTime())) return [];
    return getInstallmentDueDates(purchase, n, closeDay, dueDay);
}

/**
 * Linhas de «Pagamento fatura» no extrato (conta vinculada ao cartão), agregadas por cartão e dia de débito.
 */
export function listCardCashOutExtratoLinesForCivilDay(
    accounts,
    expenses,
    year,
    monthIndex,
    day,
    opts = {}
) {
    const target = new Date(year, monthIndex, day, 12, 0, 0, 0);
    const start = new Date(year, monthIndex, 1, 0, 0, 0, 0);
    const end = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999);
    const listPeriod = { startDate: start, endDate: end };
    const now = opts.now ?? new Date();
    const userProfile = opts.userProfile ?? null;
    const splitRequests = opts.splitRequests ?? null;
    const allExpenses = opts.allExpenses ?? expenses;
    const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const accountById = new Map((accounts || []).map((a) => [String(a.id), a]));
    const inPeriod = filterExpenseRowsForListPeriod(expenses, accounts, start, end, opts);
    const totals = new Map();

    for (const card of accounts || []) {
        if (!isCreditCardType(card.type)) continue;
        const linkedId = card.linkedAccountId != null ? String(card.linkedAccountId).trim() : '';
        if (!linkedId || !accountById.has(linkedId)) continue;
        const linked = accountById.get(linkedId);

        for (const exp of inPeriod) {
            if (String(exp.accountId ?? '') !== String(card.id)) continue;
            const dues = dueDatesForCardExpense(exp, card, now, userProfile, listPeriod);
            const n = creditCardAssinaturaEffectiveInstallmentCount(exp, card);
            const per =
                getExpensePerInstallmentDisplayAmount(exp, card) ||
                (Number(exp.amount) || 0) / Math.max(1, n);
            for (const due of dues) {
                const debitDay = cashOutExtratoDebitDate(exp, card, due, userProfile, now);
                if (!debitDay || !sameCalendarDay(debitDay, target)) continue;
                let amt = per;
                if (splitRequests?.length) {
                    amt = applySplitNetToContribution(exp, monthKey, per, splitRequests, allExpenses);
                }
                if (!Number.isFinite(amt) || amt <= 0) continue;
                const dayKey = calendarDayKeyFromDate(debitDay);
                const aggKey = `${card.id}\u0000${dayKey}`;
                const prev = totals.get(aggKey) ?? {
                    cardId: card.id,
                    cardName: String(card.name ?? 'Cartão'),
                    linkedAccountId: linkedId,
                    linkedName: String(linked?.name ?? 'Conta'),
                    amount: 0,
                    debitDayKey: dayKey,
                    latestDueKey: calendarDayKeyFromDate(due)
                };
                prev.amount += amt;
                const dueK = calendarDayKeyFromDate(due);
                if (dueK > prev.latestDueKey) prev.latestDueKey = dueK;
                totals.set(aggKey, prev);
            }
        }
    }

    const lines = [];
    for (const row of totals.values()) {
        lines.push({
            id: `cardpay-${row.cardId}--${row.debitDayKey}`,
            kind: 'expense',
            title: `Pagamento fatura — ${row.cardName}`,
            amount: row.amount,
            bank: row.linkedName,
            tag: 'Cartão · caixa',
            status: 'Confirmado',
            pending: false,
            linkedCashAccountId: row.linkedAccountId,
            cardInvoicePayment: true
        });
    }
    return lines.sort((a, b) => b.amount - a.amount);
}