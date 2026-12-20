/**
 * Fase 5.4 — Faturas e parcelas read-only (paridade Saídas / C.6 Apple).
 * Reutiliza `buildCanonicalOutflowBuckets` e motores `credit-installments` — sem motor paralelo.
 */
import type { Account, FinanceData, Movement } from '../../lib/types/finance';
import { isCreditCardType } from '../../lib/accounts';
import { civilMonthKey } from '../dinheiro/domain/expenseSummaryStats';
import { acceptedOutgoingSplits } from '../dashboard/domain/splitRequestsForBalance';
import {
    buildCanonicalOutflowBuckets,
    type CanonicalExpenseLine,
    type CanonicalInvoiceBundle
} from '../presentation/financeCanonicalLedger';
import { expenseInvoiceLineAppearsPaid } from '../dinheiro/domain/expenseLedgerBuckets';
import { expenseRowDisplayDate } from '../../lib/filterExpensesInPeriod';
import { expenseListDisplayDueDate } from '@motor/dinheiro/expense-list-period.js';
import { canonicalMoneyAmount, roundMoneyHalfUp } from '../presentation/canonicalMoney';
import { civilDayFromDate } from '../presentation/canonicalMovementDates';
import {
    computeWalletSummaryStats,
    creditCardDueAmount
} from '../dinheiro/domain/walletSummaryStats';
import { isExpenseInstallmentTableRow } from '../dinheiro/domain/expenseInstallmentTableRows';
import {
    creditCardAssinaturaEffectiveInstallmentCount,
    getCreditInstallmentIndexDueInMonthKey,
    getCreditInstallmentState,
    isCardFaturaLinkedSubscription,
    isInstallmentDuePaidForCashOut
} from '@motor/dinheiro/credit-installments.js';
import {
    parseWalletReadCivilYear,
    parseWalletReadPeriod,
    parseWalletReadThroughDay,
    type BuildFinanceWalletReadParams
} from '../wallet/financeWalletReadParams';

export const FINANCE_INVOICES_READ_PRESENTATION_VERSION = 1 as const;

export type BuildFinanceInvoicesReadParams = BuildFinanceWalletReadParams;

export type InvoiceReadInstallment = {
    index: number;
    total: number;
    due: string | null;
    dueDataAvailable: boolean;
    amount: string;
    payment: { status: 'paid' | 'pending'; isPaid: boolean };
};

export type InvoiceReadPurchase = CanonicalExpenseLine & {
    baseExpenseId: string;
    installmentIndexInPeriod: number | null;
    installmentCountEffective: number | null;
    subscriptionOnCard: boolean;
    installments: InvoiceReadInstallment[];
    /** Pagamento na fatura (paridade `expenseInvoiceLineAppearsPaid`, distinto de `payment` da lista). */
    invoicePayment: { status: 'paid' | 'pending'; isPaid: boolean };
};

export type InvoiceReadBundle = CanonicalInvoiceBundle & {
    cardName: string;
    linkedAccountId: string | null;
    billing: { closeDay: number | null; dueDay: number | null };
    limit: string;
    invoiceAmountInPeriod: string;
    availableCredit: string;
    aggregateStatus: 'paid' | 'pending' | 'partial';
    purchaseIds: string[];
};

export type InvoiceReadBucketFacet = {
    amount: string;
    count: number;
    dataAvailable?: boolean;
};

export type FinanceInvoicesReadPresentation = {
    meta: {
        version: typeof FINANCE_INVOICES_READ_PRESENTATION_VERSION;
        period: string;
        civilYear: number;
        civilMonth: number;
        monthIndex: number;
        throughDay: number;
        currency: string;
        timeZone: string;
        competenceMonthKey: string;
    };
    summaryStats: {
        monthInvoices: string;
        limitTotal: string;
        purchasingPower: string;
        limitUsagePct: number;
        creditCardCount: number;
    };
    bucket: {
        amount: string;
        count: number;
        paid: InvoiceReadBucketFacet;
        pending: InvoiceReadBucketFacet;
        partial: InvoiceReadBucketFacet;
    };
    bundles: InvoiceReadBundle[];
    purchases: InvoiceReadPurchase[];
};

function baseExpenseId(id: string): string {
    return id.includes('::inst-') ? id.split('::inst-')[0]! : id;
}

function resolveMovement(
    lineId: string,
    expenses: Movement[],
    lineById: Map<string, Movement>
): Movement | undefined {
    const fromLine = lineById.get(lineId);
    if (fromLine) return fromLine;
    const base = baseExpenseId(lineId);
    return expenses.find((e) => String(e.id) === base);
}

/** Paridade Saídas: `expenseCreditCardInvoiceFullyPaid` — parcial só com linhas pagas e pendentes na fatura. */
function bundleAggregateStatus(
    bundle: CanonicalInvoiceBundle,
    purchasesInBundle: InvoiceReadPurchase[]
): 'paid' | 'pending' | 'partial' {
    if (bundle.payment.isPaid) return 'paid';
    let paidLines = 0;
    let pendingLines = 0;
    for (const p of purchasesInBundle) {
        if (p.invoicePayment.isPaid) paidLines += 1;
        else pendingLines += 1;
    }
    if (paidLines > 0 && pendingLines > 0) return 'partial';
    return 'pending';
}

function buildInstallmentSchedule(
    expense: Movement,
    account: Account | undefined,
    userProfile: FinanceData['userProfile'],
    now: Date
): InvoiceReadInstallment[] {
    if (!account || !isCreditCardType(account.type)) return [];
    const st = getCreditInstallmentState(expense, account, now, userProfile);
    if (!st.applies || st.total < 2 || !st.dueDates?.length) return [];
    const totalAmt = Number(expense.amount) || 0;
    const per = roundMoneyHalfUp(totalAmt / st.total);
    const schedule: InvoiceReadInstallment[] = [];
    for (let i = 0; i < st.dueDates.length; i++) {
        const d = st.dueDates[i]!;
        const dueDay = civilDayFromDate(d);
        const paid = isInstallmentDuePaidForCashOut(expense, account, d, userProfile, now);
        schedule.push({
            index: i + 1,
            total: st.total,
            due: dueDay.iso,
            dueDataAvailable: dueDay.dataAvailable,
            amount: canonicalMoneyAmount(per),
            payment: { status: paid ? 'paid' : 'pending', isPaid: paid }
        });
    }
    return schedule;
}

function enrichPurchase(
    line: CanonicalExpenseLine,
    data: FinanceData,
    monthKey: string,
    monthIndex: number,
    civilYear: number,
    internalPeriod: string,
    expenseById: Map<string, Movement>,
    accountById: Map<string, Account>,
    now: Date
): InvoiceReadPurchase {
    const accounts = data.userAccounts ?? [];
    const expense =
        resolveMovement(line.id, data.userExpenses ?? [], expenseById) ??
        ({ id: baseExpenseId(line.id) } as Movement);
    const account = line.accountId
        ? accounts.find((a) => String(a.id) === String(line.accountId))
        : undefined;
    const startDate = new Date(civilYear, monthIndex, 1, 0, 0, 0, 0);
    const endDate = new Date(civilYear, monthIndex + 1, 0, 23, 59, 59, 999);
    const displayDateIso = (m: Movement) => {
        const acc = m.accountId ? accountById.get(String(m.accountId)) : undefined;
        const d =
            expenseListDisplayDueDate(m, acc, startDate, endDate) ??
            expenseRowDisplayDate(m, acc, internalPeriod, civilYear);
        return civilDayFromDate(d).iso ?? '';
    };
    const appearsPaidOnInvoice = expenseInvoiceLineAppearsPaid(
        expense,
        accountById,
        displayDateIso,
        data.userProfile,
        data.userExpenses,
        undefined,
        now
    );
    const tableRow = isExpenseInstallmentTableRow(expense) ? expense : null;
    let installmentIndexInPeriod: number | null = null;
    if (tableRow?.__instParcelIndex != null) {
        installmentIndexInPeriod = tableRow.__instParcelIndex;
    } else if (account && isCreditCardType(account.type)) {
        const meta = getCreditInstallmentIndexDueInMonthKey(expense, account, monthKey);
        installmentIndexInPeriod = meta?.index ?? null;
    }
    const nEff =
        account && isCreditCardType(account.type)
            ? creditCardAssinaturaEffectiveInstallmentCount(expense, account)
            : line.installmentCount;
    const installments = buildInstallmentSchedule(expense, account, data.userProfile, now);
    return {
        ...line,
        baseExpenseId: baseExpenseId(line.id),
        installmentIndexInPeriod,
        installmentCountEffective: nEff != null ? Number(nEff) : line.installmentCount,
        subscriptionOnCard: Boolean(account && isCardFaturaLinkedSubscription(expense, account)),
        installments,
        invoicePayment: {
            status: appearsPaidOnInvoice ? 'paid' : 'pending',
            isPaid: appearsPaidOnInvoice
        }
    };
}

export function buildFinanceInvoicesReadPresentation(
    data: FinanceData,
    params: BuildFinanceInvoicesReadParams
): FinanceInvoicesReadPresentation {
    const now = params.now ?? new Date();
    const civil = parseWalletReadPeriod(params.period);
    const civilYear = parseWalletReadCivilYear(params.civilYear, now.getFullYear());
    const monthIndex = civil.monthIndex;
    const throughDay = parseWalletReadThroughDay(params.throughDay, civilYear, monthIndex, now);
    const currency = data.userProfile?.currency ?? 'BRL';
    const internalPeriod = civil.internalPeriod;
    const monthKey = civilMonthKey(internalPeriod, civilYear) ?? '';
    const splitRequests = acceptedOutgoingSplits(data.expenseSplitRequests);

    const outflows = buildCanonicalOutflowBuckets(
        data,
        internalPeriod,
        civilYear,
        monthKey,
        splitRequests,
        { now }
    );
    const invoices = outflows.invoices;
    const expenseById = new Map((data.userExpenses ?? []).map((e) => [String(e.id), e]));
    const accounts = data.userAccounts ?? [];
    const accountById = new Map(accounts.map((a) => [String(a.id), a]));

    const stats = computeWalletSummaryStats(data, civilYear, monthIndex);

    const purchases = invoices.lines.map((line) =>
        enrichPurchase(
            line,
            data,
            monthKey,
            monthIndex,
            civilYear,
            internalPeriod,
            expenseById,
            accountById,
            now
        )
    );
    const purchaseById = new Map(purchases.map((p) => [p.id, p]));

    const bundles: InvoiceReadBundle[] = invoices.bundles.map((bundle) => {
        const card = accounts.find((a) => String(a.id) === String(bundle.accountId));
        const limitNum = card && Number.isFinite(Number(card.limit)) ? Number(card.limit) : 0;
        const invoiceNum = card ? creditCardDueAmount(card, data, civilYear, monthIndex) : 0;
        const available = Math.max(0, limitNum - invoiceNum);
        const purchaseIds = bundle.lineIds.map(String);
        const bundlePurchases = purchaseIds
            .map((id) => purchaseById.get(id))
            .filter((p): p is InvoiceReadPurchase => Boolean(p));
        return {
            ...bundle,
            cardName: card?.name ? String(card.name) : 'Cartão',
            linkedAccountId: card?.linkedAccountId ? String(card.linkedAccountId) : null,
            billing: {
                closeDay: card?.closeDay != null ? Number(card.closeDay) : card?.closingDay ?? null,
                dueDay: card?.dueDay != null ? Number(card.dueDay) : card?.dueDate ?? null
            },
            limit: canonicalMoneyAmount(limitNum),
            invoiceAmountInPeriod: canonicalMoneyAmount(invoiceNum),
            availableCredit: canonicalMoneyAmount(available),
            aggregateStatus: bundleAggregateStatus(bundle, bundlePurchases),
            purchaseIds
        };
    });

    return {
        meta: {
            version: FINANCE_INVOICES_READ_PRESENTATION_VERSION,
            period: civil.externalPeriod,
            civilYear,
            civilMonth: civil.civilMonth,
            monthIndex,
            throughDay,
            currency,
            timeZone: 'America/Recife',
            competenceMonthKey: monthKey
        },
        summaryStats: {
            monthInvoices: canonicalMoneyAmount(stats.monthInvoices),
            limitTotal: canonicalMoneyAmount(stats.limitTotal),
            purchasingPower: canonicalMoneyAmount(stats.purchasingPower),
            limitUsagePct: stats.limitUsagePct,
            creditCardCount: stats.creditCardCount
        },
        bucket: {
            amount: invoices.amount,
            count: invoices.count,
            paid: invoices.paid,
            pending: invoices.pending,
            partial: invoices.partial
        },
        bundles,
        purchases
    };
}