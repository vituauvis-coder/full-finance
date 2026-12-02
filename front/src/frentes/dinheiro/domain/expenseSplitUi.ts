import {
    expenseIdForSplitLookup,
    fullSplitActsLikeMonthlyShare,
    normalizeSplitScope,
    sumAcceptedSettledFullSplitForExpense,
    sumAcceptedSettledFullSplitForRelatedExpense
} from '@motor/dinheiro/split-net.js';
import { isLoanExpense } from '@motor/dinheiro/loan-expense.js';
import type { ExpenseSplitRequest, Movement } from '../../../lib/types/finance';
import {
    isExpenseInstallmentTableRow,
    type ExpenseInstallmentTableRow
} from './expenseInstallmentTableRows';

export type ExpenseSplitOpenContext = {
    scope: 'FULL_EXPENSE' | 'INSTALLMENT';
    installmentIndex: number | null;
    periodKey: string | null;
};

/** Paridade com `data-split-scope` / parcela do extrato legado. */
export function expenseSplitOpenContextFromRow(row: Movement): ExpenseSplitOpenContext {
    if (isExpenseInstallmentTableRow(row)) {
        const inst = row as ExpenseInstallmentTableRow;
        const idx = Number(inst.__instParcelIndex);
        return {
            scope: 'INSTALLMENT',
            installmentIndex: Number.isFinite(idx) && idx > 0 ? idx : null,
            periodKey: inst.__instPeriodKey ? String(inst.__instPeriodKey) : null
        };
    }
    const baseId = expenseIdForSplitLookup(row);
    if (baseId !== row.id && row.id.includes('::inst-')) {
        const periodKey = row.id.split('::inst-')[1] ?? null;
        return {
            scope: 'INSTALLMENT',
            installmentIndex: null,
            periodKey: periodKey ? String(periodKey) : null
        };
    }
    const n = Math.max(1, parseInt(String(row.installmentCount ?? '1'), 10) || 1);
    if (n >= 2 && isLoanExpense(row)) {
        return { scope: 'INSTALLMENT', installmentIndex: null, periodKey: null };
    }
    return { scope: 'FULL_EXPENSE', installmentIndex: null, periodKey: null };
}

/**
 * Rateio FULL aceito com valor menor que uma parcela (ex.: metade de R$ 1.170 salvo como
 * «total do lançamento») dispersa o desconto nas 12 mensalidades — não vira metade/mês.
 */
export function detectFullSplitSmallerThanInstallment(
    expense: Movement,
    splits: ExpenseSplitRequest[] | undefined
): { monthlyGross: number; splitAmount: number; installmentCount: number } | null {
    const n = Math.max(1, parseInt(String(expense?.installmentCount ?? '1'), 10) || 1);
    if (n < 2) return null;
    const total = Number(expense?.amount) || 0;
    if (total <= 0) return null;
    const per = total / n;
    const full =
        sumAcceptedSettledFullSplitForRelatedExpense(expense, splits) ||
        sumAcceptedSettledFullSplitForExpense(expense.id, splits);
    if (full <= 0 || !fullSplitActsLikeMonthlyShare(expense, full)) return null;
    return { monthlyGross: per, splitAmount: full, installmentCount: n };
}

export function proportionalNetPerMonthAfterSmallFullSplit(info: {
    monthlyGross: number;
    splitAmount: number;
    installmentCount: number;
}): number {
    return Math.max(0, info.monthlyGross - info.splitAmount);
}

export function splitStatusLabel(st: unknown) {
    const u = String(st ?? '').toUpperCase();
    if (u === 'PENDING') return 'Pendente';
    if (u === 'ACCEPTED') return 'Aceita';
    if (u === 'REJECTED') return 'Recusada';
    if (u === 'CANCELLED') return 'Cancelada';
    return u || '—';
}

export function splitStatusClass(st: unknown) {
    const u = String(st ?? '').toUpperCase();
    if (u === 'PENDING') return 'expense-split-status--pending';
    if (u === 'ACCEPTED') return 'expense-split-status--accepted';
    if (u === 'REJECTED') return 'expense-split-status--rejected';
    if (u === 'CANCELLED') return 'expense-split-status--cancelled';
    return '';
}

export function splitScopeLabel(scope: unknown) {
    return normalizeSplitScope(scope) === 'INSTALLMENT' ? 'Parcela' : 'Lançamento';
}

export function monthKeyFromExpenseDate(expense: Movement, installmentIndex: number) {
    const raw = expense.date;
    let d: Date;
    if (raw != null && typeof raw === 'object' && raw.seconds != null) {
        d = new Date(raw.seconds * 1000);
    } else {
        d = new Date(raw as string);
    }
    if (Number.isNaN(d.getTime())) d = new Date();
    d.setMonth(d.getMonth() + Math.max(0, installmentIndex - 1));
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
}

export function sumAllocatedSplitForTarget(
    outgoing: ExpenseSplitRequest[] | undefined,
    expenseId: string,
    splitScope: string,
    targetInstallmentIndex: number | null = null
) {
    const eid = expenseIdForSplitLookup(expenseId);
    const scope = normalizeSplitScope(splitScope);
    return (outgoing || [])
        .filter((s) => expenseIdForSplitLookup(s.sourceExpenseId ?? s.sourceExpense?.id) === eid)
        .filter((s) => ['PENDING', 'ACCEPTED'].includes(String(s.status ?? '').toUpperCase()))
        .filter((s) => normalizeSplitScope(s.splitScope) === scope)
        .filter((s) =>
            scope === 'INSTALLMENT'
                ? Number(s.targetInstallmentIndex || 0) === Number(targetInstallmentIndex || 0)
                : true
        )
        .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
}

export function computeSplitMoneyContext(
    expense: Movement,
    outgoing: ExpenseSplitRequest[] | undefined,
    scopeRaw: string,
    installmentIndex: number | null
) {
    const scope = normalizeSplitScope(scopeRaw);
    const total = Number(expense.amount) || 0;
    const n = Math.max(1, parseInt(String(expense.installmentCount ?? '1'), 10) || 1);
    const per = n >= 2 ? total / n : total;
    const targetMax = scope === 'INSTALLMENT' ? per : total;
    const instIdx = scope === 'INSTALLMENT' ? installmentIndex : null;
    const allocated =
        scope === 'INSTALLMENT' && (instIdx == null || !Number.isFinite(instIdx))
            ? 0
            : sumAllocatedSplitForTarget(outgoing, expense.id, scope, instIdx);
    const remaining = Math.max(0.01, targetMax - allocated);
    return { scope, n, total, per, targetMax, allocated, remaining, installmentIndex: instIdx };
}

export function outgoingForExpense(outgoing: ExpenseSplitRequest[] | undefined, expenseId: string) {
    const eid = expenseIdForSplitLookup(expenseId);
    return (outgoing || [])
        .filter((s) => expenseIdForSplitLookup(s.sourceExpenseId ?? s.sourceExpense?.id) === eid)
        .sort((a, b) => {
            const ta = new Date(a.createdAt ?? 0).getTime();
            const tb = new Date(b.createdAt ?? 0).getTime();
            return tb - ta;
        });
}
