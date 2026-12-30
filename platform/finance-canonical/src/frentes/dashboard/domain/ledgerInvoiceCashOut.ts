import {
    calendarDayKeyFromDate,
    isPeriodConfirmedForDebit,
    parseCashOutPaidOnByPeriod
} from '@motor/dinheiro/cash-out-periods.js';
import {
    getDueDatesForExpenseListPeriod,
    isInstallmentDuePaidForCashOut
} from '@motor/dinheiro/credit-installments.js';
import {
    expenseListDisplayDueDate,
    filterExpenseRowsForListPeriod,
    isCardInvoiceLinePaidInListPeriod
} from '@motor/dinheiro/expense-list-period.js';
import { isCreditCardType } from '../../../lib/accounts';
import { parseCashOutConfirmedPeriods } from '../../../lib/financePreferences';
import type { Account, Movement, UserProfile } from '../../../lib/types/finance';

export type InvoiceCashOutPlan = { expenseId: string; periodKey: string };

/** Extrato prefixa `dia:` ou `mês:dia:` antes do id do motor (`inv-…`). */
function ledgerInvoiceItemTail(itemId: string): string | null {
    const s = String(itemId ?? '');
    const idx = s.indexOf('inv-');
    if (idx < 0) return null;
    return s.slice(idx);
}

export function ledgerInvoiceDueKeyFromItemId(itemId: string): string | null {
    const bare = ledgerInvoiceItemTail(itemId);
    if (!bare) return null;
    const rest = bare.slice(4).trim();
    const split = rest.indexOf('--');
    if (split < 0) return null;
    const key = rest.slice(split + 2).trim();
    return key || null;
}

export function ledgerInvoiceCardIdFromItemId(itemId: string): string | null {
    const bare = ledgerInvoiceItemTail(itemId);
    if (!bare) return null;
    const rest = bare.slice(4).trim();
    if (!rest) return null;
    const split = rest.indexOf('--');
    if (split >= 0) return rest.slice(0, split).trim() || null;
    return rest;
}

/** Compras do mês nesta fatura. Pagar a fatura confirma todas, à vista ou parceladas. */
export function collectCardInvoiceCashOutPlans(
    cardId: string,
    year: number,
    monthIndex: number,
    expenses: Movement[],
    accounts: Account[],
    userProfile: UserProfile | null | undefined,
    now = new Date()
): { plans: InvoiceCashOutPlan[]; allSettled: boolean } {
    const card = accounts.find((a) => String(a.id) === String(cardId));
    if (!card || !isCreditCardType(card.type)) {
        return { plans: [], allSettled: true };
    }

    const startDate = new Date(year, monthIndex, 1, 0, 0, 0, 0);
    const endDate = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999);
    const listPeriod = { startDate, endDate };
    const inPeriod = filterExpenseRowsForListPeriod(expenses, accounts, startDate, endDate);

    const plans: InvoiceCashOutPlan[] = [];
    let allPaidForCashOut = true;

    for (const exp of inPeriod) {
        if (String(exp.accountId ?? '') !== String(cardId)) continue;
        if (
            isCardInvoiceLinePaidInListPeriod(
                exp,
                card,
                startDate,
                endDate,
                userProfile,
                now,
                expenses
            )
        ) {
            continue;
        }
        let dues = getDueDatesForExpenseListPeriod(exp, card, now, userProfile, listPeriod) as Date[];
        if (!dues.length) {
            const single = expenseListDisplayDueDate(exp, card, startDate, endDate);
            if (single && !Number.isNaN(single.getTime())) dues = [single];
        }
        for (const due of dues) {
            if (isInstallmentDuePaidForCashOut(exp, card, due, userProfile, now)) continue;
            allPaidForCashOut = false;
            const periodKey = calendarDayKeyFromDate(due);
            const expenseId = String(exp.id);
            if (plans.some((p) => p.expenseId === expenseId && p.periodKey === periodKey)) continue;
            plans.push({ expenseId, periodKey });
        }
    }

    return { plans, allSettled: allPaidForCashOut };
}

function startOfDay(d: Date) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
}

/** Se a fatura foi quitada antes do vencimento, rótulo do dia civil do pagamento. */
export function earliestCardInvoicePaidOnLabel(
    cardId: string,
    dueKey: string | null,
    expenses: Movement[],
    accounts: Account[],
    userProfile: UserProfile | null | undefined,
    now = new Date()
): string | null {
    if (!dueKey || !/^\d{4}-\d{2}-\d{2}$/.test(dueKey)) return null;
    const due = new Date(`${dueKey}T12:00:00`);
    if (Number.isNaN(due.getTime())) return null;
    const card = accounts.find((a) => String(a.id) === String(cardId));
    if (!card || !isCreditCardType(card.type)) return null;

    const y = due.getFullYear();
    const monthIndex = due.getMonth();
    const startDate = new Date(y, monthIndex, 1, 0, 0, 0, 0);
    const endDate = new Date(y, monthIndex + 1, 0, 23, 59, 59, 999);
    const inPeriod = filterExpenseRowsForListPeriod(expenses, accounts, startDate, endDate);

    let earliestPaid: Date | null = null;
    for (const exp of inPeriod) {
        if (String(exp.accountId ?? '') !== String(cardId)) continue;
        if (!isInstallmentDuePaidForCashOut(exp, card, due, userProfile, now)) continue;
        const paidOnMap = parseCashOutPaidOnByPeriod(exp);
        let paidKey =
            paidOnMap.get(dueKey) ||
            paidOnMap.get(dueKey.slice(0, 7)) ||
            [...paidOnMap.values()].find((v) => /^\d{4}-\d{2}-\d{2}$/.test(v));
        if (!paidKey && isPeriodConfirmedForDebit(parseCashOutConfirmedPeriods(exp), due)) {
            paidKey = calendarDayKeyFromDate(now);
        }
        if (!paidKey || !/^\d{4}-\d{2}-\d{2}$/.test(paidKey)) continue;
        const paidDay = new Date(`${paidKey}T12:00:00`);
        if (Number.isNaN(paidDay.getTime())) continue;
        if (startOfDay(paidDay).getTime() >= startOfDay(due).getTime()) continue;
        if (!earliestPaid || paidDay < earliestPaid) earliestPaid = paidDay;
    }
    if (!earliestPaid) return null;
    return earliestPaid.toLocaleDateString('pt-BR');
}