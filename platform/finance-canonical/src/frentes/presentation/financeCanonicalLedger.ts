/**
 * Sprint 04.4B.5A — listas, categorias e facetas de pagamento no contrato canônico.
 * Reutiliza seletores web; não introduz motor paralelo.
 */
import type { Account, FinanceData, Movement, UserProfile } from '../../lib/types/finance';
import { isCreditCardType } from '../../lib/accounts';
import { getPeriodDateBounds } from '../../lib/period';
import {
    expenseCashOutPeriodKey,
    expenseDueInListPeriod,
    expenseRowAppearsPaid,
    type ExpenseListPeriod
} from '../../lib/expenseRowCashOut';
import { expenseRowDisplayDate, filterExpensesInPeriod } from '../../lib/filterExpensesInPeriod';
import { filterGainsInPeriod, gainRowDisplayDate } from '../../lib/filterGainsInPeriod';
import {
    calendarDayKeyFromDate,
    monthKeyFromDate,
    parseCashOutPaidOnByPeriod
} from '@motor/dinheiro/cash-out-periods.js';
import { movementCivilDate } from '@motor/dinheiro/movement-date.js';
import {
    expenseIndefiniteMonthlyRepeat,
    expenseListDisplayDueDate,
    recurringMonthlyOccurrenceInPeriod
} from '@motor/dinheiro/expense-list-period.js';
import { gainCountsAsIncome } from '../dinheiro/domain/gainIncome';
import { isSplitReimbursementGain } from '@motor/dinheiro/split-net.js';
import { gainTopLevelCategory } from '../../lib/gainTreemap';
import { isGainFixedCategory } from '../dinheiro/domain/gainSummaryStats';
import {
    gainEstornoAppearsInLists,
    isGainEstornoRow,
    isPayrollLoanEstornoGain
} from '../dinheiro/domain/gainEstorno';
import { expenseListPaymentStatus } from '../dinheiro/domain/expensePeriodListTotal';
import {
    buildExpenseInvoiceBundles,
    EXPENSE_INVOICE_ROW_PREFIX,
    expenseIsMarkedCofrinho,
    splitExpenseLedgerRows
} from '../dinheiro/domain/expenseLedgerBuckets';
import { getExpenseSummaryContributionAmount } from '@motor/dinheiro/expense-summary-amount.js';
import { getExpensePerInstallmentDisplayAmount } from '@motor/dinheiro/credit-installments.js';
import type { ExpenseSplitRequest } from '../../lib/types/finance';
import { gainsWithSyntheticExpectedSplits } from '../dashboard/domain/syntheticSplitGains';
import {
    civilDayFromDate,
    emptySettlementDetail,
    movementCivilDayFromField,
    type CanonicalSettlementDetail
} from './canonicalMovementDates';
import { canonicalMoneyAmount, roundMoneyHalfUp } from './canonicalMoney';

type GainWithSynthetic = Movement & { __syntheticExpectedSplit?: boolean };

export type CanonicalGainLineKind =
    | 'income'
    | 'split_reimbursement'
    | 'expected_reversal'
    | 'payroll_loan_estorno'
    | 'other';

export type CanonicalGainLine = {
    id: string;
    kind: CanonicalGainLineKind;
    countsAsIncome: boolean;
    inEntradasList: boolean;
    amount: string;
    grossAmount: string;
    category: string;
    subcategory: string | null;
    description: string | null;
    accountId: string | null;
    fixedCategory: boolean;
    payment: { status: 'paid' | 'pending'; isPaid: boolean; basis?: string };
    dates: {
        competence: string | null;
        competenceDataAvailable: boolean;
        /** Somente liquidação efetiva (legado); ver settlementDetail. */
        settlement: string | null;
        settlementDetail: CanonicalSettlementDetail;
    };
    relatedExpenseId: string | null;
    syntheticExpectedSplit: boolean;
    recurringMonthly: boolean;
    installmentCount: number | null;
};

export type CanonicalCategorySlice = {
    id: string;
    name: string;
    amount: string;
    fraction: number;
    subcategories: Array<{ name: string; amount: string }>;
};

export type CanonicalExpenseLine = {
    id: string;
    bucket: 'fixed' | 'invoices' | 'extras' | 'cofrinhos';
    amount: string;
    grossAmount: string;
    category: string | null;
    subcategory: string | null;
    description: string | null;
    accountId: string | null;
    payment: { status: 'paid' | 'pending'; isPaid: boolean; basis?: string };
    dates: {
        competence: string | null;
        competenceDataAvailable: boolean;
        /** null com dueDataAvailable false — não usar competence como vencimento. */
        due: string | null;
        dueDataAvailable: boolean;
        /** Somente liquidação efetiva (cashOutPaidOn); null se pago sem data registrada. */
        settlement: string | null;
        settlementDetail: CanonicalSettlementDetail;
    };
    recurringMonthly: boolean;
    installmentCount: number | null;
    isCofrinho: boolean;
    inLedgerMain: boolean;
    sharing: { grossAmount: string; netAmount: string } | null;
};

export type CanonicalBucketPaymentFacet = {
    amount: string;
    count: number;
    /** false quando o contrato ainda não expõe a faceta (não confundir amount 0 com homologação). */
    dataAvailable?: boolean;
};

export type CanonicalInvoiceBundle = {
    id: string;
    accountId: string;
    grossAmount: string;
    netAmount: string;
    lineCount: number;
    lineIds: string[];
    payment: { status: 'paid' | 'pending'; isPaid: boolean; basis: 'invoice_aggregate_row' };
    dates: {
        due: string | null;
        dueDataAvailable: boolean;
        settlement: string | null;
        settlementDetail: CanonicalSettlementDetail;
    };
};

export type CanonicalOutflowBucketExtended = {
    amount: string;
    count: number;
    paid: CanonicalBucketPaymentFacet;
    pending: CanonicalBucketPaymentFacet;
    partial: CanonicalBucketPaymentFacet;
    lines: CanonicalExpenseLine[];
};

export type CanonicalInvoicesBucket = CanonicalOutflowBucketExtended & {
    /** Faturas agregadas por cartão (paridade `buildExpenseInvoiceBundles`). */
    bundles: CanonicalInvoiceBundle[];
};

type CanonicalLedgerContext = {
    userProfile: UserProfile | null;
    listPeriod: ExpenseListPeriod;
    now: Date;
};

function expenseCompetenceDay(
    m: Movement,
    account: Account | undefined,
    ctx: CanonicalLedgerContext
): { iso: string | null; dataAvailable: boolean } {
    const occ = recurringMonthlyOccurrenceInPeriod(
        m,
        ctx.listPeriod.startDate,
        ctx.listPeriod.endDate,
        account
    );
    if (occ) return civilDayFromDate(occ);
    return movementCivilDayFromField(m.date);
}

function expenseDueInPeriod(
    m: Movement,
    account: Account | undefined,
    ctx: CanonicalLedgerContext
): Date | null {
    return (
        expenseDueInListPeriod(m, account, ctx.userProfile, ctx.listPeriod, ctx.now) ??
        expenseListDisplayDueDate(m, account, ctx.listPeriod.startDate, ctx.listPeriod.endDate)
    );
}

function expenseSettlementDetail(
    m: Movement,
    account: Account | undefined,
    ctx: CanonicalLedgerContext,
    appearsPaid: boolean,
    due: Date | null
): CanonicalSettlementDetail {
    const dueDay = civilDayFromDate(due);
    if (!appearsPaid) {
        return {
            effective: null,
            derived: dueDay.iso,
            effectiveDataAvailable: false,
            derivedDataAvailable: dueDay.dataAvailable
        };
    }
    const paidOn = parseCashOutPaidOnByPeriod(m);
    const keys = new Set<string>();
    if (due) {
        keys.add(calendarDayKeyFromDate(due));
        keys.add(monthKeyFromDate(due));
    }
    keys.add(expenseCashOutPeriodKey(m, account, ctx.userProfile, ctx.listPeriod, ctx.now));
    if (ctx.listPeriod.startDate) {
        keys.add(monthKeyFromDate(ctx.listPeriod.startDate));
    }
    for (const k of keys) {
        const v = paidOn.get(k);
        if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
            return {
                effective: v,
                derived: null,
                effectiveDataAvailable: true,
                derivedDataAvailable: false
            };
        }
    }
    return {
        effective: null,
        derived: dueDay.iso,
        effectiveDataAvailable: false,
        derivedDataAvailable: dueDay.dataAvailable
    };
}

function expensePaymentBasis(m: Movement, account: Account | undefined): string {
    const id = String(m.id ?? '');
    if (id.startsWith(EXPENSE_INVOICE_ROW_PREFIX)) return 'invoice_aggregate_row';
    if (account && isCreditCardType(account.type)) return 'card_installment_due_in_period';
    if (expenseIndefiniteMonthlyRepeat(m, account) || m.recurringMonthly === true) {
        return 'account_competence_cash_out_confirm';
    }
    return 'account_movement_or_period_confirm';
}

function classifyGain(m: Movement): CanonicalGainLineKind {
    if (isSplitReimbursementGain(m)) return 'split_reimbursement';
    if (isGainEstornoRow(m)) return 'expected_reversal';
    if (isPayrollLoanEstornoGain(m)) return 'payroll_loan_estorno';
    if (gainCountsAsIncome(m)) return 'income';
    return 'other';
}

function inEntradasList(m: Movement): boolean {
    if (!gainEstornoAppearsInLists(m)) return false;
    return gainCountsAsIncome(m) || Boolean((m as GainWithSynthetic).__syntheticExpectedSplit);
}

function mapGainLine(m: Movement, internalPeriod: string, civilYear: number): CanonicalGainLine {
    const kind = classifyGain(m);
    const top = gainTopLevelCategory(m);
    const sub = m.subcategory ? String(m.subcategory).trim() : null;
    const amt = roundMoneyHalfUp(Number(m.amount) || 0);
    const isPaid = m.isPaid !== false;
    const displayDate = gainRowDisplayDate(m, internalPeriod, civilYear);
    const competence = civilDayFromDate(displayDate);
    const movementDay = movementCivilDayFromField(m.date);
    const settlementDetail: CanonicalSettlementDetail = isPaid
        ? {
              effective: movementDay.iso,
              derived: null,
              effectiveDataAvailable: movementDay.dataAvailable,
              derivedDataAvailable: false
          }
        : emptySettlementDetail();
    return {
        id: String(m.id),
        kind,
        countsAsIncome: gainCountsAsIncome(m),
        inEntradasList: inEntradasList(m),
        amount: canonicalMoneyAmount(amt),
        grossAmount: canonicalMoneyAmount(amt),
        category: top,
        subcategory: sub,
        description: m.description ? String(m.description) : null,
        accountId: m.accountId ? String(m.accountId) : null,
        fixedCategory: isGainFixedCategory(top),
        payment: { status: isPaid ? 'paid' : 'pending', isPaid },
        dates: {
            competence: competence.iso,
            competenceDataAvailable: competence.dataAvailable,
            settlement: settlementDetail.effective,
            settlementDetail
        },
        relatedExpenseId: m.relatedExpenseId ? String(m.relatedExpenseId) : null,
        syntheticExpectedSplit: Boolean((m as GainWithSynthetic).__syntheticExpectedSplit),
        recurringMonthly: Boolean(m.recurringMonthly),
        installmentCount:
            m.installmentCount != null && Number.isFinite(Number(m.installmentCount))
                ? Number(m.installmentCount)
                : null
    };
}

function buildGainCategories(rows: Movement[]): CanonicalCategorySlice[] {
    const incomeRows = rows.filter((m) => gainCountsAsIncome(m));
    const total = incomeRows.reduce((s, m) => s + (Number(m.amount) || 0), 0);
    if (total <= 0) return [];
    const byTop = new Map<string, Movement[]>();
    for (const m of incomeRows) {
        const key = gainTopLevelCategory(m);
        const list = byTop.get(key) ?? [];
        list.push(m);
        byTop.set(key, list);
    }
    const slices: CanonicalCategorySlice[] = [];
    for (const [name, group] of byTop) {
        const sum = group.reduce((s, m) => s + (Number(m.amount) || 0), 0);
        const subs = new Map<string, number>();
        for (const m of group) {
            const sub = (m.subcategory && String(m.subcategory).trim()) || '—';
            subs.set(sub, (subs.get(sub) ?? 0) + (Number(m.amount) || 0));
        }
        slices.push({
            id: name,
            name,
            amount: canonicalMoneyAmount(roundMoneyHalfUp(sum)),
            fraction: total > 0 ? sum / total : 0,
            subcategories: [...subs.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([subName, subSum]) => ({
                    name: subName,
                    amount: canonicalMoneyAmount(roundMoneyHalfUp(subSum))
                }))
        });
    }
    slices.sort((a, b) => parseFloat(b.amount) - parseFloat(a.amount));
    return slices;
}

export function buildCanonicalIncomeLedger(
    data: FinanceData,
    internalPeriod: string,
    civilYear: number
): {
    displayLines: CanonicalGainLine[];
    statsLines: CanonicalGainLine[];
    categories: CanonicalCategorySlice[];
} {
    const syntheticGains = gainsWithSyntheticExpectedSplits({
        period: internalPeriod,
        civilYear,
        gains: data.userGains ?? [],
        expenses: data.userExpenses ?? [],
        accounts: data.userAccounts ?? [],
        splitBundle: data.expenseSplitRequests
    });
    const inPeriod = filterGainsInPeriod(
        data.userGains ?? [],
        internalPeriod,
        civilYear,
        { paymentStatus: new Set(['paid', 'unpaid']) },
        {
            expenses: data.userExpenses ?? [],
            accounts: data.userAccounts ?? [],
            outgoingSplits: data.expenseSplitRequests?.outgoing
        }
    );
  const displaySource = [
        ...inPeriod,
        ...syntheticGains.filter((g) => !inPeriod.some((r) => String(r.id) === String(g.id)))
    ];
    const displayRows = displaySource
        .filter((m) => inEntradasList(m))
        .map((m) => mapGainLine(m, internalPeriod, civilYear));

    const statsRows = filterGainsInPeriod(
        data.userGains ?? [],
        internalPeriod,
        civilYear,
        { paymentStatus: new Set(['paid', 'unpaid']) },
        {
            expenses: data.userExpenses ?? [],
            accounts: data.userAccounts ?? [],
            outgoingSplits: data.expenseSplitRequests?.outgoing
        }
    );
    const statsLines = statsRows
        .filter((m) => gainCountsAsIncome(m))
        .map((m) => mapGainLine(m, internalPeriod, civilYear));
    const categories = buildGainCategories(statsRows);

    return { displayLines: displayRows, statsLines, categories };
}

function mapExpenseLine(
    m: Movement,
    bucket: CanonicalExpenseLine['bucket'],
    accounts: Account[],
    splitRequests: ExpenseSplitRequest[],
    allExpenses: Movement[],
    monthKey: string,
    ctx: CanonicalLedgerContext
): CanonicalExpenseLine {
    const acc = m.accountId ? accounts.find((a) => String(a.id) === String(m.accountId)) : undefined;
    const gross = roundMoneyHalfUp(
        getExpensePerInstallmentDisplayAmount(m, acc) || Number(m.amount) || 0
    );
    const net = roundMoneyHalfUp(
        getExpenseSummaryContributionAmount(m, acc, splitRequests, allExpenses, monthKey)
    );
    const appearsPaid = expenseRowAppearsPaid(
        m,
        acc,
        ctx.userProfile,
        ctx.listPeriod,
        ctx.now,
        allExpenses
    );
    const dueDate = expenseDueInPeriod(m, acc, ctx);
    const dueDay = civilDayFromDate(dueDate);
    const competenceDay = expenseCompetenceDay(m, acc, ctx);
    const settlementDetail = expenseSettlementDetail(m, acc, ctx, appearsPaid, dueDate);
    const sharing =
        Math.abs(gross - net) > 0.001
            ? { grossAmount: canonicalMoneyAmount(gross), netAmount: canonicalMoneyAmount(net) }
            : null;
    return {
        id: String(m.id),
        bucket,
        amount: canonicalMoneyAmount(net),
        grossAmount: canonicalMoneyAmount(gross),
        category: m.category ? String(m.category) : null,
        subcategory: m.subcategory ? String(m.subcategory) : null,
        description: m.description ? String(m.description) : null,
        accountId: m.accountId ? String(m.accountId) : null,
        payment: {
            status: appearsPaid ? 'paid' : 'pending',
            isPaid: appearsPaid,
            basis: expensePaymentBasis(m, acc)
        },
        dates: {
            competence: competenceDay.iso,
            competenceDataAvailable: competenceDay.dataAvailable,
            due: dueDay.iso,
            dueDataAvailable: dueDay.dataAvailable,
            settlement: settlementDetail.effective,
            settlementDetail
        },
        recurringMonthly: Boolean(m.recurringMonthly),
        installmentCount:
            m.installmentCount != null && Number.isFinite(Number(m.installmentCount))
                ? Number(m.installmentCount)
                : null,
        isCofrinho: expenseIsMarkedCofrinho(m),
        inLedgerMain: !expenseIsMarkedCofrinho(m),
        sharing
    };
}

function facetFromLines(lines: CanonicalExpenseLine[]): {
    paid: CanonicalBucketPaymentFacet;
    pending: CanonicalBucketPaymentFacet;
    partial: CanonicalBucketPaymentFacet;
} {
    let paid = 0;
    let pending = 0;
    let paidCount = 0;
    let pendingCount = 0;
    for (const line of lines) {
        const v = parseFloat(line.amount);
        if (line.payment.status === 'pending') {
            pending += v;
            pendingCount += 1;
        } else {
            paid += v;
            paidCount += 1;
        }
    }
    return {
        paid: { amount: canonicalMoneyAmount(roundMoneyHalfUp(paid)), count: paidCount },
        pending: { amount: canonicalMoneyAmount(roundMoneyHalfUp(pending)), count: pendingCount },
        partial: { amount: canonicalMoneyAmount(0), count: 0, dataAvailable: false }
    };
}

export function buildCanonicalOutflowBuckets(
    data: FinanceData,
    internalPeriod: string,
    civilYear: number,
    monthKey: string,
    splitRequests: ExpenseSplitRequest[],
    opts?: { now?: Date }
): {
    fixed: CanonicalOutflowBucketExtended;
    invoices: CanonicalInvoicesBucket;
    extras: CanonicalOutflowBucketExtended;
    cofrinhos: CanonicalOutflowBucketExtended;
    ledgerMainLines: CanonicalExpenseLine[];
} {
    const accounts = data.userAccounts ?? [];
    const expenses = data.userExpenses ?? [];
    const now = opts?.now ?? new Date();
    const { startDate, endDate } = getPeriodDateBounds(internalPeriod, civilYear);
    const ctx: CanonicalLedgerContext = {
        userProfile: data.userProfile ?? null,
        listPeriod: { startDate, endDate },
        now
    };
    const listRows = filterExpensesInPeriod(expenses, accounts, internalPeriod, civilYear, {
        paymentStatus: expenseListPaymentStatus()
    });
    const accountById = new Map(accounts.map((a) => [String(a.id), a]));
    const { essential, faturaLines, other, cofrinhos: cofRows } = splitExpenseLedgerRows(
        listRows,
        accountById
    );

    function buildBucket(
        bucket: CanonicalExpenseLine['bucket'],
        rows: Movement[]
    ): CanonicalOutflowBucketExtended {
        const lines = rows.map((m) =>
            mapExpenseLine(m, bucket, accounts, splitRequests, expenses, monthKey, ctx)
        );
        const facets = facetFromLines(lines);
        const total = lines.reduce((s, l) => s + parseFloat(l.amount), 0);
        return {
            amount: canonicalMoneyAmount(roundMoneyHalfUp(total)),
            count: lines.length,
            ...facets,
            lines
        };
    }

    const fixed = buildBucket('fixed', essential);
    const invoicesBase = buildBucket('invoices', faturaLines);
    const invoiceBundlesRaw = buildExpenseInvoiceBundles(
        faturaLines,
        accountById,
        (id) => accounts.find((a) => String(a.id) === String(id ?? ''))?.name ?? 'Cartão',
        (m) => {
            const acc = m.accountId ? accountById.get(String(m.accountId)) : undefined;
            const d = expenseRowDisplayDate(m, acc, internalPeriod, civilYear);
            return civilDayFromDate(d).iso ?? '';
        },
        (m, acc) => getExpensePerInstallmentDisplayAmount(m, acc) || Number(m.amount) || 0,
        startDate,
        endDate,
        ctx.userProfile,
        expenses,
        ctx.now
    );
    const bundles: CanonicalInvoiceBundle[] = invoiceBundlesRaw.map((b) => {
        const card = accountById.get(String(b.accountId));
        let netSum = 0;
        for (const line of b.lines) {
            netSum += getExpenseSummaryContributionAmount(
                line,
                card,
                splitRequests,
                expenses,
                monthKey
            );
        }
        const appearsPaid = b.summary.isPaid === true;
        const dueDay = movementCivilDayFromField(b.summary.date);
        const settlementDetail = expenseSettlementDetail(
            b.summary,
            card,
            ctx,
            appearsPaid,
            b.summary.date && !Number.isNaN(new Date(b.summary.date).getTime())
                ? movementCivilDate(b.summary.date)
                : null
        );
        return {
            id: String(b.id),
            accountId: String(b.accountId),
            grossAmount: canonicalMoneyAmount(roundMoneyHalfUp(Number(b.summary.amount) || 0)),
            netAmount: canonicalMoneyAmount(roundMoneyHalfUp(netSum)),
            lineCount: b.lines.length,
            lineIds: b.lines.map((l) => String(l.id)),
            payment: {
                status: appearsPaid ? 'paid' : 'pending',
                isPaid: appearsPaid,
                basis: 'invoice_aggregate_row'
            },
            dates: {
                due: dueDay.iso,
                dueDataAvailable: dueDay.dataAvailable,
                settlement: settlementDetail.effective,
                settlementDetail
            }
        };
    });
    const invoices: CanonicalInvoicesBucket = { ...invoicesBase, bundles };
    const extras = buildBucket('extras', other);
    const cofrinhos = buildBucket('cofrinhos', cofRows);
    const ledgerMainLines = [...fixed.lines, ...invoices.lines, ...extras.lines].filter(
        (l) => l.inLedgerMain
    );
    return { fixed, invoices, extras, cofrinhos, ledgerMainLines };
}

export function sumGainIncomeAmount(lines: CanonicalGainLine[]): number {
    return roundMoneyHalfUp(
        lines.filter((l) => l.countsAsIncome).reduce((s, l) => s + parseFloat(l.amount), 0)
    );
}

export function sumCategoryAmount(slices: CanonicalCategorySlice[]): number {
    return roundMoneyHalfUp(slices.reduce((s, c) => s + parseFloat(c.amount), 0));
}

export function sumExpenseLines(lines: CanonicalExpenseLine[]): number {
    return roundMoneyHalfUp(lines.reduce((s, l) => s + parseFloat(l.amount), 0));
}

export function buildCanonicalExpenseCategories(
    lines: CanonicalExpenseLine[]
): CanonicalCategorySlice[] {
    const total = lines.reduce((s, l) => s + parseFloat(l.amount), 0);
    if (total <= 0) return [];
    const byCat = new Map<string, CanonicalExpenseLine[]>();
    for (const line of lines) {
        const key = (line.category && line.category.trim()) || 'Outros';
        const list = byCat.get(key) ?? [];
        list.push(line);
        byCat.set(key, list);
    }
    const slices: CanonicalCategorySlice[] = [];
    for (const [name, group] of byCat) {
        const sum = group.reduce((s, l) => s + parseFloat(l.amount), 0);
        const subs = new Map<string, number>();
        for (const l of group) {
            const sub = (l.subcategory && l.subcategory.trim()) || '—';
            subs.set(sub, (subs.get(sub) ?? 0) + parseFloat(l.amount));
        }
        slices.push({
            id: name,
            name,
            amount: canonicalMoneyAmount(roundMoneyHalfUp(sum)),
            fraction: sum / total,
            subcategories: [...subs.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([subName, subSum]) => ({
                    name: subName,
                    amount: canonicalMoneyAmount(roundMoneyHalfUp(subSum))
                }))
        });
    }
    slices.sort((a, b) => parseFloat(b.amount) - parseFloat(a.amount));
    return slices;
}