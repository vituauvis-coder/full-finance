import { isInstallmentDuePaidForCashOut } from '@motor/dinheiro/credit-installments.js';
import { type ExpenseListPeriod } from '../../../lib/expenseRowCashOut';
import { expenseIsFiniteFixedCommitment } from '@motor/dinheiro/expense-fixed-commitment.js';
import {
    expenseAnchorDueInListPeriod,
    expenseListDisplayDueDate,
    isCardInvoiceLinePaidInListPeriod,
    resolveCreditBillingDays
} from '@motor/dinheiro/expense-list-period.js';
import { isCreditCardType } from '../../../lib/accounts';
import { expenseListDisplayAmount } from '../../../lib/filterExpensesInPeriod';
import { parseCashOutConfirmedPeriods } from '../../../lib/financePreferences';
import type { Account, Movement, UserProfile } from '../../../lib/types/finance';
import { EXPENSE_COFRINHO_CATEGORY } from './cofrinhoConstants';
import {
    isExpenseInstallmentTableRow,
    type ExpenseInstallmentTableRow
} from './expenseInstallmentTableRows';

export const EXPENSE_INVOICE_ROW_PREFIX = 'invoice::';

export function isExpenseInvoiceRowId(id: string): boolean {
    return id.startsWith(EXPENSE_INVOICE_ROW_PREFIX);
}

export function expenseInvoiceRowId(accountId: string): string {
    return `${EXPENSE_INVOICE_ROW_PREFIX}${accountId}`;
}

/** Linha de cartão na lista do período (compõe a fatura). */
export function isExpenseFaturaLine(
    m: Movement,
    accountById: Map<string, Account>
): boolean {
    const acc = m.accountId ? accountById.get(String(m.accountId)) : undefined;
    return !!(acc && isCreditCardType(acc.type));
}

export function expenseIsMarkedEssential(m: Movement): boolean {
    return (
        m.isFixed === true ||
        m.isFixed === 'true' ||
        m.isFixed === 1 ||
        m.isFixed === '1'
    );
}

function movementAccount(m: Movement, accountById: Map<string, Account>): Account | undefined {
    return m.accountId ? accountById.get(String(m.accountId)) : undefined;
}

/** Fixa no extrato/KPIs: chip Fixa ou compromisso com fim (empréstimo / N parcelas em conta). */
export function expenseCountsAsFixedEssential(m: Movement, accountById: Map<string, Account>): boolean {
    const acc = movementAccount(m, accountById);
    if (expenseIsMarkedEssential(m)) return true;
    if (isExpenseFaturaLine(m, accountById)) return false;
    return expenseIsFiniteFixedCommitment(m, acc);
}

function expenseBelongsInFixedLedgerTabCore(
    m: Movement,
    acc: Account | undefined
): boolean {
    if (expenseIsMarkedEssential(m)) return true;
    if (m.recurringMonthly === true && acc && !isCreditCardType(acc.type)) return true;
    return expenseIsFiniteFixedCommitment(m, acc);
}

/**
 * Aba «Despesas fixas» — débito em conta: aluguel (Fixa), empréstimo, mensalidade N× (ex. PUC).
 * Cartão → só Faturas. Fora do mês atual a lista vira linhas `__instRow` (só a parcela do período).
 */
export function expenseBelongsInFixedLedgerTab(
    m: Movement,
    accountById: Map<string, Account>
): boolean {
    if (isExpenseFaturaLine(m, accountById)) return false;
    const acc = movementAccount(m, accountById);
    if (isExpenseInstallmentTableRow(m)) {
        return expenseBelongsInFixedLedgerTabCore(m, acc);
    }
    return expenseBelongsInFixedLedgerTabCore(m, acc);
}

export function expenseIsMarkedCofrinho(m: Movement): boolean {
    if (
        m.isCofrinho === true ||
        m.isCofrinho === 'true' ||
        m.isCofrinho === 1 ||
        m.isCofrinho === '1'
    ) {
        return true;
    }
    return String(m.category ?? '').trim() === EXPENSE_COFRINHO_CATEGORY;
}

/**
 * Visões do extrato personalizado.
 * Fixas: chip Fixa, empréstimo ou N parcelas em conta (com fim); cartão só em Faturas.
 * Faturas: todas as linhas de cartão no período.
 * Cofrinhos: lançamentos marcados como reserva/cofrinho.
 * Outras: demais despesas (não essencial, não cartão, não cofrinho).
 */
export function splitExpenseLedgerRows(
    rows: Movement[],
    accountById: Map<string, Account>
): { essential: Movement[]; faturaLines: Movement[]; other: Movement[]; cofrinhos: Movement[] } {
    const essential: Movement[] = [];
    const faturaLines: Movement[] = [];
    const other: Movement[] = [];
    const cofrinhos: Movement[] = [];
    for (const m of rows) {
        if (expenseIsMarkedCofrinho(m)) {
            cofrinhos.push(m);
            continue;
        }
        const onCard = isExpenseFaturaLine(m, accountById);
        const inFixedTab = expenseBelongsInFixedLedgerTab(m, accountById);
        if (inFixedTab) essential.push(m);
        if (onCard) faturaLines.push(m);
        if (!inFixedTab && !onCard) other.push(m);
    }
    return { essential, faturaLines, other, cofrinhos };
}

export type ExpenseInvoiceBundle = {
    id: string;
    accountId: string;
    lines: Movement[];
    summary: Movement;
};

function expenseBaseId(m: Movement): string {
    return m.id.includes('::inst-') ? m.id.split('::inst-')[0]! : m.id;
}

function resolveExpenseForInvoiceLine(
    m: Movement,
    allExpenses: Movement[] | null | undefined,
    overrides?: Map<string, Movement>
): Movement {
    const baseId = expenseBaseId(m);
    const fromOverride = overrides?.get(baseId);
    if (fromOverride) return fromOverride;
    return allExpenses?.find((e) => e.id === baseId) ?? m;
}

/** Vencimento usado no status da fatura: o mesmo da confirmação de caixa, não a data exibida da cobrança. */
function invoiceLineDueForPaidStatus(
    m: Movement,
    expense: Movement,
    acc: Account,
    displayDateIso: (m: Movement) => string,
    userProfile: UserProfile | null | undefined,
    now: Date,
    periodStart?: Date,
    periodEnd?: Date
): Date | null {
    if (isExpenseInstallmentTableRow(m)) {
        const due = (m as ExpenseInstallmentTableRow).__instDueDate;
        if (due && !Number.isNaN(due.getTime())) return due;
    }
    if (periodStart && periodEnd) {
        const anchor = expenseAnchorDueInListPeriod(
            expense,
            acc,
            periodStart,
            periodEnd,
            userProfile,
            now
        );
        if (anchor && !Number.isNaN(anchor.getTime())) return anchor;
    }
    const iso = displayDateIso(m);
    const fallback = iso && !Number.isNaN(new Date(iso).getTime()) ? new Date(iso) : null;
    return fallback;
}

/**
 * Linha da fatura no período listado aparece como paga.
 * Com `listPeriod`, a fatura quitada marca todas as linhas daquele mês.
 */
export function expenseInvoiceLineAppearsPaid(
    m: Movement,
    accountById: Map<string, Account>,
    displayDateIso: (m: Movement) => string,
    userProfile: UserProfile | null | undefined,
    allExpenses: Movement[] | null | undefined,
    overrides?: Map<string, Movement>,
    listPeriod?: ExpenseListPeriod | null,
    now: Date = new Date()
): boolean {
    const expense = resolveExpenseForInvoiceLine(m, allExpenses, overrides);
    const accountId = String(expense.accountId ?? m.accountId ?? '');
    const acc = accountId ? accountById.get(accountId) : undefined;
    if (acc && isCreditCardType(acc.type)) {
        if (
            listPeriod &&
            isCardInvoiceLinePaidInListPeriod(
                expense,
                acc,
                listPeriod.startDate,
                listPeriod.endDate,
                userProfile,
                now,
                allExpenses
            )
        ) {
            return true;
        }
        const due = invoiceLineDueForPaidStatus(
            m,
            expense,
            acc,
            displayDateIso,
            userProfile,
            now,
            listPeriod?.startDate,
            listPeriod?.endDate
        );
        if (due) {
            return !!isInstallmentDuePaidForCashOut(expense, acc, due, userProfile, now);
        }
        return false;
    }
    return expense.isPaid !== false;
}

export function expenseCreditCardInvoiceFullyPaid(
    accountId: string,
    faturaLines: Movement[],
    accountById: Map<string, Account>,
    displayDateIso: (m: Movement) => string,
    userProfile: UserProfile | null | undefined,
    allExpenses: Movement[] | null | undefined,
    overrides?: Map<string, Movement>,
    listPeriod?: ExpenseListPeriod | null,
    now: Date = new Date()
): boolean {
    const acc = accountById.get(accountId);
    if (!acc || !isCreditCardType(acc.type)) return false;
    const lines = faturaLines.filter((m) => String(m.accountId ?? '') === accountId);
    if (!lines.length) return false;
    return lines.every((m) =>
        expenseInvoiceLineAppearsPaid(
            m,
            accountById,
            displayDateIso,
            userProfile,
            allExpenses,
            overrides,
            listPeriod,
            now
        )
    );
}

export function expenseAfterMarkPaid(
    expense: Movement,
    opts: { isPaid?: boolean; periodKey?: string }
): Movement {
    let next: Movement = { ...expense };
    if (opts.isPaid) next = { ...next, isPaid: true };
    if (opts.periodKey) {
        const keys = new Set([...parseCashOutConfirmedPeriods(next), opts.periodKey].filter(Boolean));
        next = {
            ...next,
            cashOutConfirmedPeriods: keys.size > 0 ? JSON.stringify([...keys]) : next.cashOutConfirmedPeriods ?? null
        };
    }
    return next;
}

/** Vencimento do cartão quando o recorte é um único mês. Não segue a cobrança mais tardia. */
function cardInvoiceDueInSingleMonth(
    acc: Account | undefined,
    periodStart?: Date,
    periodEnd?: Date
): Date | null {
    if (!acc || !periodStart || !periodEnd) return null;
    if (
        periodStart.getFullYear() !== periodEnd.getFullYear() ||
        periodStart.getMonth() !== periodEnd.getMonth()
    ) {
        return null;
    }
    const { dueDay } = resolveCreditBillingDays(acc);
    if (dueDay == null) return null;
    const lastDay = new Date(periodStart.getFullYear(), periodStart.getMonth() + 1, 0).getDate();
    const day = Math.min(Math.max(1, Number(dueDay)), lastDay);
    return new Date(periodStart.getFullYear(), periodStart.getMonth(), day, 12, 0, 0, 0);
}

function invoiceLineDueForBundleDate(
    m: Movement,
    acc: Account | undefined,
    periodStart?: Date,
    periodEnd?: Date
): Date | null {
    const inst = m as ExpenseInstallmentTableRow;
    if (inst.__instDueDate && !Number.isNaN(inst.__instDueDate.getTime())) {
        const d = inst.__instDueDate;
        if (periodStart && periodEnd && (d < periodStart || d > periodEnd)) return null;
        return d;
    }
    if (!acc || !periodStart || !periodEnd) return null;
    return expenseListDisplayDueDate(m, acc, periodStart, periodEnd);
}

/** Uma linha de fatura por cartão no período (competência do mês), como antes da divisão por vencimento. */
export function buildExpenseInvoiceBundles(
    faturaLines: Movement[],
    accountById: Map<string, Account>,
    accountLabel: (id?: string) => string,
    displayDateIso: (m: Movement) => string,
    lineAmount: (m: Movement, account: Account | undefined) => number = (m, account) =>
        expenseListDisplayAmount(m, account),
    periodStart?: Date,
    periodEnd?: Date,
    userProfile?: UserProfile | null,
    allExpenses?: Movement[] | null,
    now: Date = new Date()
): ExpenseInvoiceBundle[] {
    const groups = new Map<string, Movement[]>();
    for (const m of faturaLines) {
        const aid = String(m.accountId ?? '');
        if (!aid) continue;
        const bucket = groups.get(aid);
        if (bucket) bucket.push(m);
        else groups.set(aid, [m]);
    }

    const bundles: ExpenseInvoiceBundle[] = [];
    const listPeriod: ExpenseListPeriod | null =
        periodStart && periodEnd ? { startDate: periodStart, endDate: periodEnd } : null;
    for (const [accountId, lines] of groups) {
        let total = 0;
        let latestDue = 0;
        let allPaid = true;
        const card = accountById.get(accountId);
        const cardDue = cardInvoiceDueInSingleMonth(card, periodStart, periodEnd);
        if (cardDue) latestDue = cardDue.getTime();
        for (const m of lines) {
            const acc = accountById.get(accountId);
            total += lineAmount(m, acc);
            const due = invoiceLineDueForBundleDate(m, acc, periodStart, periodEnd);
            const ts = due && !Number.isNaN(due.getTime()) ? due.getTime() : 0;
            if (!cardDue && ts > latestDue) latestDue = ts;
            if (!cardDue && ts === 0) {
                const iso = displayDateIso(m);
                const fallback = iso ? new Date(iso).getTime() : 0;
                if (!Number.isNaN(fallback) && fallback > latestDue) latestDue = fallback;
            }
            if (
                !expenseInvoiceLineAppearsPaid(
                    m,
                    accountById,
                    displayDateIso,
                    userProfile,
                    allExpenses,
                    undefined,
                    listPeriod,
                    now
                )
            ) {
                allPaid = false;
            }
        }
        const id = expenseInvoiceRowId(accountId);
        const name = accountLabel(accountId);
        bundles.push({
            id,
            accountId,
            lines: [...lines],
            summary: {
                id,
                accountId,
                amount: total,
                description: `Fatura — ${name}`,
                category: 'Cartão de crédito',
                subcategory: `${lines.length} lançamento${lines.length === 1 ? '' : 's'}`,
                isPaid: allPaid,
                date: latestDue > 0 ? new Date(latestDue).toISOString() : undefined
            }
        });
    }

    bundles.sort(
        (a, b) =>
            new Date(b.summary.date ?? 0).getTime() - new Date(a.summary.date ?? 0).getTime() ||
            (Number(b.summary.amount) || 0) - (Number(a.summary.amount) || 0)
    );
    return bundles;
}