import {
    creditCardAssinaturaEffectiveInstallmentCount,
    expenseCategoryIsAssinatura,
    getCurrentMonthInstallmentMeta,
    getDueDatesForExpenseListPeriod,
    getInstallmentState,
    getParcelNumberInFullSchedule,
    isInstallmentDuePaidForCashOut,
    scopeInstallmentStateToListPeriod
} from '@motor/dinheiro/credit-installments.js';
import { expenseAnchorDueInListPeriod } from '@motor/dinheiro/expense-list-period.js';
import { isCreditCardType } from '../../../lib/accounts';
import { isLoanExpense } from '@motor/dinheiro/loan-expense.js';
import {
    expenseHasRecurrenceGroup,
    expenseRecurrenceSeriesPeers
} from '@motor/dinheiro/expense-recurrence-siblings.js';
import { expenseRowAppearsPaid } from '../../../lib/expenseRowCashOut';
import { movementDate } from '../../../lib/period';
import type { Account, Movement, UserProfile } from '../../../lib/types/finance';
import {
    isExpenseInstallmentTableRow,
    type ExpenseInstallmentTableRow
} from './expenseInstallmentTableRows';

export type InstallmentListPeriod = {
    startDate: Date;
    endDate: Date;
};

export type InstallmentMonthParcel = {
    index: number;
    total: number | null;
    paid: boolean;
    scope: 'row' | 'period';
};

export type InstallmentLabelParts = {
    total: number;
    paidCount: number;
    remaining: number;
    allPaid: boolean;
    monthParcel: InstallmentMonthParcel | null;
    sliceMode?: 'month' | 'contract';
};

export function expenseInstallmentLabelSliceMode(listPeriod: InstallmentListPeriod | null): 'month' | 'contract' {
    if (!listPeriod) return 'contract';
    const s = listPeriod.startDate;
    const e = listPeriod.endDate;
    if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) return 'month';
    return 'contract';
}

/**
 * Parcela visível no mês/período do filtro — paridade com
 * `resolveExpenseInstallmentMonthParcel` do legacy.
 */
export function resolveExpenseInstallmentMonthParcel(
    expense: Movement,
    account: Account | undefined,
    userProfile: UserProfile | null | undefined,
    now: Date,
    listPeriod: InstallmentListPeriod | null
): InstallmentMonthParcel | null {
    const inst = expense as ExpenseInstallmentTableRow;
    if (isExpenseInstallmentTableRow(expense)) {
        const index = Number(inst.__instParcelIndex);
        const total = Number(inst.__instParcelTotal);
        if (!Number.isFinite(index) || index < 1) return null;
        return {
            index,
            total: Number.isFinite(total) && total >= 2 ? total : null,
            paid: !!inst.__instParcelPaid,
            scope: 'row'
        };
    }

    let due: Date | null = null;
    if (listPeriod) {
        const dues = getDueDatesForExpenseListPeriod(
            expense,
            account,
            now,
            userProfile,
            listPeriod
        ) as Date[];
        if (dues.length >= 1) due = dues[0]!;
        if (!due) {
            due = expenseAnchorDueInListPeriod(
                expense,
                account,
                listPeriod.startDate,
                listPeriod.endDate,
                userProfile,
                now
            );
        }
    } else {
        const meta = getCurrentMonthInstallmentMeta(expense, account, userProfile, now);
        if (meta.hasCurrentMonth && meta.currentDue) due = meta.currentDue as Date;
    }
    if (!due) return null;

    const index = getParcelNumberInFullSchedule(expense, account, due, now, userProfile);
    if (!index) return null;
    const rawN = parseInt(String(expense.installmentCount ?? '1'), 10) || 1;
    const effN =
        account && isCreditCardType(account.type)
            ? creditCardAssinaturaEffectiveInstallmentCount(expense, account)
            : rawN;
    const total = Math.max(2, effN);
    const paid = !!isInstallmentDuePaidForCashOut(expense, account, due, userProfile, now);
    return { index, total, paid, scope: 'period' };
}

function normalizeDescKey(expense: Movement) {
    return String(expense.description ?? '')
        .trim()
        .toLowerCase();
}

/** Contrato N× «sombra» (valor total) espelhando a série mensal formal. */
function findShadowInstallmentContract(
    expense: Movement,
    allExpenses: Movement[] | null | undefined
): Movement | null {
    if (expenseCategoryIsAssinatura(expense)) return null;
    if (!allExpenses?.length) return null;
    const key = normalizeDescKey(expense);
    if (!key) return null;
    const acc = String(expense.accountId ?? '');
    for (const e of allExpenses) {
        if (!e || String(e.id) === String(expense.id)) continue;
        if (normalizeDescKey(e) !== key) continue;
        if (acc && String(e.accountId ?? '') !== acc) continue;
        const n = parseInt(String(e.installmentCount ?? ''), 10);
        if (!Number.isFinite(n) || n < 2) continue;
        if (expenseHasRecurrenceGroup(e)) continue;
        return e;
    }
    return null;
}

/**
 * Série mensal (empréstimo/aluguel 1 linha/mês): total e «Quitada» a partir das linhas do grupo.
 */
function getRecurrenceSeriesInstallmentLabelParts(
    expense: Movement,
    account: Account | undefined,
    userProfile: UserProfile | null | undefined,
    now: Date,
    listPeriod: InstallmentListPeriod | null,
    allExpenses: Movement[] | null | undefined
): InstallmentLabelParts | null {
    const peers = expenseRecurrenceSeriesPeers(expense, allExpenses ?? []);
    const contract = findShadowInstallmentContract(expense, allExpenses);
    const contractN = contract
        ? Math.max(2, parseInt(String(contract.installmentCount ?? ''), 10) || 0)
        : 0;

    if (peers.length < 2) {
        if (!contract || contractN < 2) return null;
        const st = getInstallmentState(contract, account, now, userProfile);
        if (!st.applies || st.total < 2) return null;
        return {
            total: st.total,
            paidCount: st.paidCount,
            remaining: st.remaining,
            allPaid: !!st.allPaid,
            monthParcel: resolveExpenseInstallmentMonthParcel(
                contract,
                account,
                userProfile,
                now,
                listPeriod
            )
        };
    }

    const total = Math.max(peers.length, contractN);
    if (total < 2) return null;

    let paidCount = 0;
    for (const p of peers) {
        if (expenseRowAppearsPaid(p, account, userProfile, listPeriod, now)) paidCount += 1;
    }
    const remaining = Math.max(0, total - paidCount);
    const allPaid = paidCount >= total;

    const sorted = [...peers].sort((a, b) => movementDate(a).getTime() - movementDate(b).getTime());
    const rowIdx = sorted.findIndex((p) => String(p.id) === String(expense.id));
    let monthParcel: InstallmentMonthParcel | null = null;
    if (rowIdx >= 0) {
        monthParcel = {
            index: rowIdx + 1,
            total,
            paid: expenseRowAppearsPaid(expense, account, userProfile, listPeriod, now),
            scope: 'row'
        };
    }

    return { total, paidCount, remaining, allPaid, monthParcel };
}

/**
 * Dados da coluna «Parcelas» — paridade com `getExpenseInstallmentLabelParts` do legacy.
 */
export function getExpenseInstallmentLabelParts(
    expense: Movement | null | undefined,
    account: Account | undefined,
    userProfile: UserProfile | null | undefined,
    now: Date = new Date(),
    listPeriod: InstallmentListPeriod | null = null,
    allExpenses?: Movement[] | null
): InstallmentLabelParts | null {
    if (!expense) return null;
    const inst = expense as ExpenseInstallmentTableRow;
    if (inst.__instRow && inst.__instEmptyPeriod) return null;

    const nField = Math.max(
        1,
        parseInt(String(expense.installmentCount ?? inst.__instParcelTotal ?? '1'), 10) || 1
    );
    const nParc = parseInt(String(expense.installmentCount ?? ''), 10);
    const nCardEff =
        account && isCreditCardType(account.type)
            ? creditCardAssinaturaEffectiveInstallmentCount(expense, account)
            : nParc;
    if (account && isCreditCardType(account.type) && expenseCategoryIsAssinatura(expense) && nCardEff < 2) {
        return null;
    }
    const cardOrLoan =
        (account && isCreditCardType(account.type) && Number.isFinite(nParc) && nCardEff >= 2) ||
        (isLoanExpense(expense) &&
            (!account || !isCreditCardType(account.type)) &&
            Number.isFinite(nParc) &&
            nParc >= 2) ||
        (Number.isFinite(nParc) && nParc >= 2);

    const st0 = getInstallmentState(expense, account, now, userProfile);
    if (cardOrLoan && st0.applies && st0.total >= 2) {
        const sliceMode = expenseInstallmentLabelSliceMode(listPeriod);
        const st =
            listPeriod && sliceMode === 'contract'
                ? scopeInstallmentStateToListPeriod(st0, expense, account, now, userProfile, listPeriod)
                : st0;

        return {
            total: st0.total,
            paidCount: st.paidCount,
            remaining: st.remaining,
            allPaid: sliceMode === 'month' ? !!st0.allPaid : !!st.allPaid,
            sliceMode,
            monthParcel: resolveExpenseInstallmentMonthParcel(
                expense,
                account,
                userProfile,
                now,
                listPeriod
            )
        };
    }

    return getRecurrenceSeriesInstallmentLabelParts(
        expense,
        account,
        userProfile,
        now,
        listPeriod,
        allExpenses
    );
}
