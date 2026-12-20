/**
 * Sprint 04.4B.5A — listas, categorias e facetas de pagamento no contrato canônico.
 * Reutiliza seletores web; não introduz motor paralelo.
 */
import type { Account, FinanceData, Movement } from '../../lib/types/finance';
import { filterGainsInPeriod } from '../../lib/filterGainsInPeriod';
import { filterExpensesInPeriod } from '../../lib/filterExpensesInPeriod';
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
    expenseIsMarkedCofrinho,
    splitExpenseLedgerRows
} from '../dinheiro/domain/expenseLedgerBuckets';
import { getExpenseSummaryContributionAmount } from '@motor/dinheiro/expense-summary-amount.js';
import { getExpensePerInstallmentDisplayAmount } from '@motor/dinheiro/credit-installments.js';
import type { ExpenseSplitRequest } from '../../lib/types/finance';
import { gainsWithSyntheticExpectedSplits } from '../dashboard/domain/syntheticSplitGains';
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
    payment: { status: 'paid' | 'pending'; isPaid: boolean };
    dates: { competence: string | null; settlement: string | null };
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
    payment: { status: 'paid' | 'pending'; isPaid: boolean };
    dates: {
        competence: string | null;
        /** null com dataAvailable false — não usar competence como vencimento. */
        due: string | null;
        dueDataAvailable: boolean;
        settlement: string | null;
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

export type CanonicalOutflowBucketExtended = {
    amount: string;
    count: number;
    paid: CanonicalBucketPaymentFacet;
    pending: CanonicalBucketPaymentFacet;
    partial: CanonicalBucketPaymentFacet;
    lines: CanonicalExpenseLine[];
};

function movementCompetenceISO(m: Movement): string | null {
    const raw = String(m.date ?? '').trim();
    return raw.length >= 10 ? raw.slice(0, 10) : null;
}

function settlementISO(m: Movement, monthKey: string): string | null {
    const map = m.cashOutPaidOn;
    if (!map || typeof map !== 'object') return movementCompetenceISO(m);
    const direct = map[monthKey] ?? map[monthKey.slice(0, 7)];
    if (typeof direct === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(direct)) return direct;
    return movementCompetenceISO(m);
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

function mapGainLine(m: Movement): CanonicalGainLine {
    const kind = classifyGain(m);
    const top = gainTopLevelCategory(m);
    const sub = m.subcategory ? String(m.subcategory).trim() : null;
    const amt = roundMoneyHalfUp(Number(m.amount) || 0);
    const isPaid = m.isPaid !== false;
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
            competence: movementCompetenceISO(m),
            settlement: isPaid ? movementCompetenceISO(m) : null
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
        .map(mapGainLine);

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
    const statsLines = statsRows.filter((m) => gainCountsAsIncome(m)).map(mapGainLine);
    const categories = buildGainCategories(statsRows);

    return { displayLines: displayRows, statsLines, categories };
}

function mapExpenseLine(
    m: Movement,
    bucket: CanonicalExpenseLine['bucket'],
    accounts: Account[],
    splitRequests: ExpenseSplitRequest[],
    allExpenses: Movement[],
    monthKey: string
): CanonicalExpenseLine {
    const acc = m.accountId ? accounts.find((a) => String(a.id) === String(m.accountId)) : undefined;
    const gross = roundMoneyHalfUp(
        getExpensePerInstallmentDisplayAmount(m, acc) || Number(m.amount) || 0
    );
    const net = roundMoneyHalfUp(
        getExpenseSummaryContributionAmount(m, acc, splitRequests, allExpenses, monthKey)
    );
    const isPaid = m.isPaid !== false;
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
        payment: { status: isPaid ? 'paid' : 'pending', isPaid },
        dates: {
            competence: movementCompetenceISO(m),
            due: null,
            dueDataAvailable: false,
            settlement: isPaid ? settlementISO(m, monthKey) : null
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
    splitRequests: ExpenseSplitRequest[]
): {
    fixed: CanonicalOutflowBucketExtended;
    invoices: CanonicalOutflowBucketExtended;
    extras: CanonicalOutflowBucketExtended;
    cofrinhos: CanonicalOutflowBucketExtended;
    ledgerMainLines: CanonicalExpenseLine[];
} {
    const accounts = data.userAccounts ?? [];
    const expenses = data.userExpenses ?? [];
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
            mapExpenseLine(m, bucket, accounts, splitRequests, expenses, monthKey)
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
    const invoices = buildBucket('invoices', faturaLines);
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