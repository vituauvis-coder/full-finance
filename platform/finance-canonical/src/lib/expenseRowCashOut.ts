import {
    canConfirmInstallmentPeriodForCashOut,
    creditCardAssinaturaEffectiveInstallmentCount,
    expenseCategoryIsAssinatura,
    firstInstallmentDueInListPeriod,
    getInstallmentState,
    isCardFaturaLinkedSubscription,
    isInstallmentDuePaidForCashOut,
    shouldDeferCashOutForMonthlyFixedSeries
} from '@motor/dinheiro/credit-installments.js';
import {
    expenseAnchorDueInListPeriod,
    expenseCardSubscriptionInvoiceDueInListPeriod,
    expenseIndefiniteMonthlyRepeat,
    expenseListDisplayDueDate,
    isCardInvoiceLinePaidInListPeriod,
    recurringMonthlyOccurrenceInPeriod
} from '@motor/dinheiro/expense-list-period.js';
import { removeCashOutPaidOnKeys } from '@motor/dinheiro/cash-out-periods.js';
import {
    calendarDayKeyFromDate,
    getFinancePreferences,
    isPeriodConfirmedForDebit,
    monthKeyFromDate,
    parseCashOutConfirmedPeriods,
    shouldDeferCreditCardCashOut
} from './financePreferences';
import { accountEligibleForExpensePix } from '@motor/dinheiro/expense-payment-accounts.js';
import { expenseRecurrenceSeriesPeers } from '@motor/dinheiro/expense-recurrence-siblings.js';
import { isCreditCardType } from './accounts';
import { movementDate } from './period';
import type { Account, Movement, UserProfile } from './types/finance';

type ToggleRowMeta = Movement & {
    __instDueDate?: Date;
    __instPeriodKey?: string;
};

export function resolveExpenseToggleExpenseId(m: Movement): string {
    const id = String(m.id ?? '');
    if (id.includes('::inst-')) return id.split('::inst-')[0]!;
    if (id.includes('::syn-')) return id.split('::syn-')[0]!;
    return id;
}

export type ExpenseUnpaidCashOutPlan =
    | { kind: 'confirm'; expenseId: string; periodKey: string; due: Date }
    | { kind: 'batch-is-paid'; expenseId: string };

/**
 * Saídas em conta (PIX/banco): divisão mensal, recorrente ou N× exigem `confirm-cash-out`;
 * só `isPaid` não atualiza o badge «Pendente».
 */
export function planExpenseUnpaidCashOutToggle(
    m: Movement,
    account: Account | undefined,
    userProfile: UserProfile | null | undefined,
    listPeriod: ExpenseListPeriod | null | undefined,
    allExpenses: Movement[] | null | undefined,
    now: Date = new Date()
): ExpenseUnpaidCashOutPlan | null {
    if (!account || isCreditCardType(account.type)) return null;
    if (!accountEligibleForExpensePix(account)) return null;
    if (expenseRowAppearsPaid(m, account, userProfile, listPeriod, now, allExpenses)) return null;

    const expenseId = resolveExpenseToggleExpenseId(m);
    const stored = allExpenses?.find((e) => e.id === expenseId) ?? m;
    const inst = m as ToggleRowMeta;

    const due =
        inst.__instDueDate && !Number.isNaN(inst.__instDueDate.getTime())
            ? inst.__instDueDate
            : (expenseDueInListPeriod(stored, account, userProfile, listPeriod, now) ??
              movementDate(m));

    if (Number.isNaN(due.getTime())) return null;

    const periodKey = (inst.__instPeriodKey && String(inst.__instPeriodKey).trim()) || calendarDayKeyFromDate(due);

    const st = getInstallmentState(stored, account, now, userProfile);
    const seriesMonthly = expenseRecurrenceSeriesPeers(stored, allExpenses ?? []).length >= 2;
    const deferFixed = shouldDeferCashOutForMonthlyFixedSeries(stored, account, userProfile);
    const recurring = stored.recurringMonthly === true;
    const installmentContract = st.applies && st.total >= 2;

    const confirmed = parseCashOutConfirmedPeriods(stored);
    const periodSettled = isPeriodConfirmedForDebit(confirmed, due);
    const instOpen =
        installmentContract && !isInstallmentDuePaidForCashOut(stored, account, due, userProfile, now);

    const needsConfirm =
        seriesMonthly ||
        deferFixed ||
        recurring ||
        installmentContract ||
        instOpen ||
        !periodSettled;

    if (needsConfirm) {
        return { kind: 'confirm', expenseId, periodKey, due };
    }

    return { kind: 'batch-is-paid', expenseId };
}

export type ExpenseListPeriod = {
    startDate: Date;
    endDate: Date;
};

/** Cartão: parcelado, assinatura ou modo confirmação — exige `confirm-cash-out`, não só `isPaid`. */
export function creditCardExpenseNeedsPeriodCashConfirm(
    expense: Movement,
    account: Account | undefined,
    userProfile?: UserProfile | null
): boolean {
    if (!account || !isCreditCardType(account.type)) return false;
    const n = creditCardAssinaturaEffectiveInstallmentCount(expense, account);
    if (n >= 2) return true;
    if (expenseCategoryIsAssinatura(expense)) return true;
    if (isCardFaturaLinkedSubscription(expense, account)) return true;
    if (shouldDeferCreditCardCashOut(getFinancePreferences(userProfile))) return true;
    if (parseCashOutConfirmedPeriods(expense).size > 0) return true;
    return false;
}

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

export { removeCashOutPaidOnKeys };

/** Vencimento da parcela (ou do lançamento) que cai no período filtrado da lista. */
export function expenseDueInListPeriod(
    expense: Movement,
    account: Account | undefined,
    userProfile: UserProfile | null | undefined,
    listPeriod: ExpenseListPeriod | null | undefined,
    now: Date = new Date()
): Date | null {
    if (!listPeriod) return null;
    const subscriptionDue = expenseCardSubscriptionInvoiceDueInListPeriod(
        expense,
        account,
        listPeriod.startDate,
        listPeriod.endDate
    );
    if (subscriptionDue) return subscriptionDue;
    const st = getInstallmentState(expense, account, now, userProfile);
    const nInst = Math.max(1, parseInt(String(expense.installmentCount ?? '1'), 10) || 1);
    const creditCard = !!(account && isCreditCardType(account.type));
    const creditParcelado = !!(creditCard && nInst >= 2);

    if (st.applies && Array.isArray(st.dueDates) && st.dueDates.length) {
        const anchor = expenseAnchorDueInListPeriod(
            expense,
            account,
            listPeriod.startDate,
            listPeriod.endDate,
            userProfile,
            now
        );
        if (anchor) return anchor;
        const monthDue = firstInstallmentDueInListPeriod(st, listPeriod);
        if (monthDue) return monthDue;
        if (creditCard || st.total >= 2) {
            const displayDue = expenseListDisplayDueDate(
                expense,
                account,
                listPeriod.startDate,
                listPeriod.endDate
            );
            if (displayDue) return displayDue;
            return null;
        }
    }

    if (creditParcelado) {
        const displayDue = expenseListDisplayDueDate(
            expense,
            account,
            listPeriod.startDate,
            listPeriod.endDate
        );
        if (displayDue) return displayDue;
        return null;
    }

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
/** Série mês a mês esconde o contrato N×. Se o contrato já confirmou aquele mês, a linha da série está paga. */
export function seriesMonthPaidOnHiddenContract(
    row: Movement,
    allExpenses: Movement[] | null | undefined
): boolean {
    const gid = String(row.recurrenceGroupId ?? '').trim();
    if (!gid) return false;
    const n = Math.max(1, parseInt(String(row.installmentCount ?? '1'), 10) || 1);
    if (n >= 2) return false;
    const desc = String(row.description ?? '').trim().toLowerCase();
    const accountId = String(row.accountId ?? '');
    if (!desc || !accountId) return false;
    const due = movementDate(row);
    if (Number.isNaN(due.getTime())) return false;
    const month = monthKeyFromDate(due);
    const day = calendarDayKeyFromDate(due);
    for (const other of allExpenses ?? []) {
        if (String(other.id) === String(row.id)) continue;
        if (String(other.accountId ?? '') !== accountId) continue;
        if (String(other.description ?? '').trim().toLowerCase() !== desc) continue;
        if (String(other.recurrenceGroupId ?? '').trim()) continue;
        const nOther = Math.max(1, parseInt(String(other.installmentCount ?? '1'), 10) || 1);
        if (nOther < 2) continue;
        for (const key of parseCashOutConfirmedPeriods(other)) {
            if (key === month || key === day || key.startsWith(`${month}-`)) return true;
        }
    }
    return false;
}

export function expenseRowAppearsPaid(
    m: Movement,
    account?: Account,
    userProfile?: UserProfile | null,
    listPeriod?: ExpenseListPeriod | null,
    now: Date = new Date(),
    allExpenses?: Movement[] | null
) {
    if (String(m.id ?? '').startsWith('invoice::')) return m.isPaid === true;

    const creditCard = !!(account && isCreditCardType(account.type));
    const nInst = creditCard
        ? creditCardAssinaturaEffectiveInstallmentCount(m, account)
        : Math.max(1, parseInt(String(m.installmentCount ?? '1'), 10) || 1);
    const creditParcelado = !!(creditCard && nInst >= 2);
    const st = getInstallmentState(m, account, now, userProfile);

    if (listPeriod && creditParcelado && st.applies && st.dueDates?.length) {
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

    if (creditParcelado && st.applies && st.dueDates?.length) {
        const due = expenseDueInListPeriod(m, account, userProfile, listPeriod ?? null, now);
        if (due) {
            return !!isInstallmentDuePaidForCashOut(m, account, due, userProfile, now);
        }
        return false;
    }

    if (listPeriod && creditCard) {
        if (
            isCardInvoiceLinePaidInListPeriod(
                m,
                account,
                listPeriod.startDate,
                listPeriod.endDate,
                userProfile,
                now,
                allExpenses
            )
        ) {
            return true;
        }
        const due = expenseDueInListPeriod(m, account, userProfile, listPeriod, now);
        if (!due) return false;
        return !!isInstallmentDuePaidForCashOut(m, account, due, userProfile, now);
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
    if (creditCard && expenseCategoryIsAssinatura(m)) {
        const due = expenseDueInListPeriod(m, account, userProfile, listPeriod ?? null, now);
        if (!due) return false;
        return !!isInstallmentDuePaidForCashOut(m, account, due, userProfile, now);
    }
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
    const creditCard = !!(account && isCreditCardType(account.type));
    const nInst = creditCard
        ? creditCardAssinaturaEffectiveInstallmentCount(m, account)
        : Math.max(1, parseInt(String(m.installmentCount ?? '1'), 10) || 1);
    const creditParcelado = !!(creditCard && nInst >= 2);
    const st = getInstallmentState(m, account, now, userProfile);

    if (listPeriod && creditParcelado && st.applies && st.dueDates?.length) {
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
        const due = expenseDueInListPeriod(m, account, userProfile, listPeriod, now);
        if (due) {
            const recurringDue = recurringOccurrenceInListPeriod(m, account, listPeriod);
            if (recurringDue) {
                return !!isInstallmentDuePaidForCashOut(m, account, recurringDue, userProfile, now);
            }
            if (shouldDeferCashOutForMonthlyFixedSeries(m, account, userProfile)) {
                return !!isInstallmentDuePaidForCashOut(m, account, due, userProfile, now);
            }
            // PIX/conta à vista: criar o lançamento já marca isPaid. Isso debita o saldo.
            // Recorrente e fixa mensal continuam exigindo confirmação do período.
            if (m.isPaid === true) return true;
            return isPeriodConfirmedForDebit(parseCashOutConfirmedPeriods(m), due);
        }
    }

    const skipGlobalPaidFlag =
        !!(account && !isCreditCardType(account.type) && m.recurringMonthly === true && listPeriod);
    if (m.isPaid === true && !skipGlobalPaidFlag) return true;
    const d = movementDate(m);
    if (Number.isNaN(d.getTime())) return false;
    const dueFallback = listPeriod
        ? expenseDueInListPeriod(m, account, userProfile, listPeriod, now)
        : null;
    if (dueFallback) {
        return isPeriodConfirmedForDebit(parseCashOutConfirmedPeriods(m), dueFallback);
    }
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
    const st = getInstallmentState(m, account, now, userProfile);
    if (listPeriod && st.applies && st.dueDates?.length) {
        const due = expenseDueInListPeriod(m, account, userProfile, listPeriod, now);
        if (due && canConfirmInstallmentPeriodForCashOut(m, account, due, userProfile, now)) return true;
    }

    if (
        listPeriod &&
        account &&
        !isCreditCardType(account.type) &&
        shouldDeferCashOutForMonthlyFixedSeries(m, account, userProfile)
    ) {
        const due = expenseDueInListPeriod(m, account, userProfile, listPeriod, now);
        if (due && canConfirmInstallmentPeriodForCashOut(m, account, due, userProfile, now)) return true;
        return false;
    }

    if (expenseRowAppearsPaid(m, account, userProfile, listPeriod, now)) return false;

    if (!account || isCreditCardType(account.type)) return false;
    if (!accountEligibleForExpensePix(account)) return false;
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
    if (due) {
        if (account && shouldDeferCashOutForMonthlyFixedSeries(m, account, userProfile)) {
            return monthKeyFromDate(due);
        }
        return calendarDayKeyFromDate(due);
    }
    return monthKeyFromDate(movementDate(m));
}
