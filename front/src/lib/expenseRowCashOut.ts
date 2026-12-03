import {
    canConfirmInstallmentPeriodForCashOut,
    getInstallmentState,
    isInstallmentDuePaidForCashOut,
    shouldDeferCashOutForMonthlyFixedSeries
} from '@motor/dinheiro/credit-installments.js';
import {
    expenseIndefiniteMonthlyRepeat,
    recurringMonthlyOccurrenceInPeriod
} from '@motor/dinheiro/expense-list-period.js';
import {
    calendarDayKeyFromDate,
    isPeriodConfirmedForDebit,
    monthKeyFromDate,
    parseCashOutConfirmedPeriods
} from './financePreferences';
import { isCreditCardType, isPixBankAccountType } from './accounts';
import { movementDate } from './period';
import type { Account, Movement, UserProfile } from './types/finance';

export type ExpenseListPeriod = {
    startDate: Date;
    endDate: Date;
};

function startOfDay(d: Date) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
}

function recurringOccurrenceInListPeriod(
    expense: Movement,
    account: Account | undefined,
    listPeriod: ExpenseListPeriod | null | undefined
): Date | null {
    if (!listPeriod || !account || isCreditCardType(account.type)) return null;
    if (!expenseIndefiniteMonthlyRepeat(expense, account)) return null;
    return recurringMonthlyOccurrenceInPeriod(
        expense,
        listPeriod.startDate,
        listPeriod.endDate,
        account
    );
}

/** Remove confirmação de caixa de um mês (recorrente / fixa com confirmação manual). */
export function filterCashOutConfirmedAfterRemoval(
    expense: Movement,
    removalKeys: string[]
): string | null {
    const remove = new Set(removalKeys.map((k) => String(k).trim()).filter(Boolean));
    for (const k of removalKeys) {
        const s = String(k).trim();
        if (s.length >= 7 && /^\d{4}-\d{2}/.test(s)) remove.add(s.slice(0, 7));
    }
    const kept = [...parseCashOutConfirmedPeriods(expense)].filter((k) => !remove.has(k));
    return kept.length > 0 ? JSON.stringify(kept) : null;
}

export function cashOutRemovalKeysForDueDate(due: Date): string[] {
    return [calendarDayKeyFromDate(due), monthKeyFromDate(due)];
}

/** Vencimento da parcela (ou do lançamento) que cai no período filtrado da lista. */
export function expenseDueInListPeriod(
    expense: Movement,
    account: Account | undefined,
    userProfile: UserProfile | null | undefined,
    listPeriod: ExpenseListPeriod | null | undefined,
    now: Date = new Date()
): Date | null {
    if (!listPeriod) return null;
    const st = getInstallmentState(expense, account, now, userProfile);
    const nInst = Math.max(1, parseInt(String(expense.installmentCount ?? '1'), 10) || 1);
    const creditCard = !!(account && isCreditCardType(account.type));
    const creditParcelado = !!(creditCard && nInst >= 2);

    if (st.applies && Array.isArray(st.dueDates) && st.dueDates.length) {
        const t0 = startOfDay(listPeriod.startDate).getTime();
        const t1 = listPeriod.endDate.getTime();
        for (const d of st.dueDates as Date[]) {
            const u = startOfDay(d).getTime();
            if (u >= t0 && u <= t1) return d;
        }
        if (creditCard || st.total >= 2) return null;
    }

    if (creditParcelado) return null;

    const recurringDue = recurringOccurrenceInListPeriod(expense, account, listPeriod);
    if (recurringDue) return recurringDue;

    const d = movementDate(expense);
    if (Number.isNaN(d.getTime())) return null;
    const u = startOfDay(d).getTime();
    if (u < startOfDay(listPeriod.startDate).getTime() || u > listPeriod.endDate.getTime()) {
        return null;
    }
    return d;
}

/**
 * Status «Pago» na lista de saídas — paridade com `formatExpenseTableStatusBadgeHtml` do legado.
 * Cartão/empréstimo parcelado: só a parcela com vencimento no mês filtrado.
 */
export function expenseRowAppearsPaid(
    m: Movement,
    account?: Account,
    userProfile?: UserProfile | null,
    listPeriod?: ExpenseListPeriod | null,
    now: Date = new Date()
) {
    const nInst = Math.max(1, parseInt(String(m.installmentCount ?? '1'), 10) || 1);
    const creditCard = !!(account && isCreditCardType(account.type));
    const creditParcelado = !!(creditCard && nInst >= 2);
    const st = getInstallmentState(m, account, now, userProfile);

    if (listPeriod && creditCard && st.applies && st.dueDates?.length) {
        const due = expenseDueInListPeriod(m, account, userProfile, listPeriod, now);
        if (!due) return false;
        return !!isInstallmentDuePaidForCashOut(m, account, due, userProfile, now);
    }

    if (listPeriod && ((st.applies && st.total >= 2) || creditParcelado)) {
        if (!st.applies || st.total < 2) {
            return false;
        }
        const due = expenseDueInListPeriod(m, account, userProfile, listPeriod, now);
        if (!due) return false;
        return !!isInstallmentDuePaidForCashOut(m, account, due, userProfile, now);
    }

    if (creditCard && st.applies && st.dueDates?.length) {
        const due = expenseDueInListPeriod(m, account, userProfile, listPeriod ?? null, now);
        if (due) {
            return !!isInstallmentDuePaidForCashOut(m, account, due, userProfile, now);
        }
        return false;
    }

    if (listPeriod && account && !isCreditCardType(account.type)) {
        const recurringDue = recurringOccurrenceInListPeriod(m, account, listPeriod);
        if (recurringDue) {
            return !!isInstallmentDuePaidForCashOut(m, account, recurringDue, userProfile, now);
        }
        if (shouldDeferCashOutForMonthlyFixedSeries(m, account, userProfile)) {
            const due = expenseDueInListPeriod(m, account, userProfile, listPeriod, now);
            if (!due) return false;
            return !!isInstallmentDuePaidForCashOut(m, account, due, userProfile, now);
        }
    }

    const skipGlobalPaidFlag = !!(
        listPeriod &&
        account &&
        !isCreditCardType(account.type) &&
        (expenseIndefiniteMonthlyRepeat(m, account) || m.recurringMonthly === true)
    );
    if (m.isPaid !== false && !skipGlobalPaidFlag) return true;
    const d = movementDate(m);
    if (Number.isNaN(d.getTime())) return false;
    return isPeriodConfirmedForDebit(parseCashOutConfirmedPeriods(m), d);
}

/**
 * Saída já debitada no caixa (extrato / «Saldo em conta»).
 * Não assume pago quando `isPaid` está indefinido — só `isPaid === true`, parcela confirmada ou período no ledger.
 */
export function expenseSettledInCashAccount(
    m: Movement,
    account?: Account,
    userProfile?: UserProfile | null,
    listPeriod?: ExpenseListPeriod | null,
    now: Date = new Date()
): boolean {
    const nInst = Math.max(1, parseInt(String(m.installmentCount ?? '1'), 10) || 1);
    const creditCard = !!(account && isCreditCardType(account.type));
    const creditParcelado = !!(creditCard && nInst >= 2);
    const st = getInstallmentState(m, account, now, userProfile);

    if (listPeriod && creditCard && st.applies && st.dueDates?.length) {
        const due = expenseDueInListPeriod(m, account, userProfile, listPeriod, now);
        if (!due) return false;
        return !!isInstallmentDuePaidForCashOut(m, account, due, userProfile, now);
    }

    if (listPeriod && ((st.applies && st.total >= 2) || creditParcelado)) {
        if (!st.applies || st.total < 2) return false;
        const due = expenseDueInListPeriod(m, account, userProfile, listPeriod, now);
        if (!due) return false;
        return !!isInstallmentDuePaidForCashOut(m, account, due, userProfile, now);
    }

    if (listPeriod && account && !isCreditCardType(account.type)) {
        const recurringDue = recurringOccurrenceInListPeriod(m, account, listPeriod);
        if (recurringDue) {
            return !!isInstallmentDuePaidForCashOut(m, account, recurringDue, userProfile, now);
        }
    }

    const skipGlobalPaidFlag =
        !!(account && !isCreditCardType(account.type) && m.recurringMonthly === true && listPeriod);
    if (m.isPaid === true && !skipGlobalPaidFlag) return true;
    const d = movementDate(m);
    if (Number.isNaN(d.getTime())) return false;
    return isPeriodConfirmedForDebit(parseCashOutConfirmedPeriods(m), d);
}

/**
 * Clique em Pendente deve confirmar débito no caixa (série/conta com confirmação manual),
 * em vez de só marcar `isPaid`.
 */
export function expenseRowCanConfirmCashOut(
    m: Movement,
    account: Account | undefined,
    userProfile?: UserProfile | null,
    listPeriod?: ExpenseListPeriod | null,
    now: Date = new Date()
) {
    if (expenseRowAppearsPaid(m, account, userProfile, listPeriod, now)) return false;

    const st = getInstallmentState(m, account, now, userProfile);
    if (listPeriod && st.applies && st.dueDates?.length) {
        const due = expenseDueInListPeriod(m, account, userProfile, listPeriod, now);
        if (!due) return false;
        return !!canConfirmInstallmentPeriodForCashOut(m, account, due, userProfile, now);
    }

    if (!account || isCreditCardType(account.type)) return false;
    if (!isPixBankAccountType(account.type) && !account.type) return false;
    const d = movementDate(m);
    if (Number.isNaN(d.getTime())) return false;
    const confirmed = parseCashOutConfirmedPeriods(m);
    if (isPeriodConfirmedForDebit(confirmed, d)) return false;
    return true;
}

export function expenseCashOutPeriodKey(
    m: Movement,
    account?: Account,
    userProfile?: UserProfile | null,
    listPeriod?: ExpenseListPeriod | null,
    now: Date = new Date()
) {
    const due = expenseDueInListPeriod(m, account, userProfile, listPeriod, now);
    if (due) return calendarDayKeyFromDate(due);
    return monthKeyFromDate(movementDate(m));
}
