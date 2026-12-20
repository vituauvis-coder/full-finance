/**
 * Fase 5.4 — Faturas e parcelas read-only (paridade Saídas / C.6 Apple).
 * Reutiliza `buildCanonicalOutflowBuckets` e motores `credit-installments` — sem motor paralelo.
 */
import type { Account, FinanceData, Movement } from '../../lib/types/finance';
import { civilMonthKey } from '../dinheiro/domain/expenseSummaryStats';
import { acceptedOutgoingSplits } from '../dashboard/domain/splitRequestsForBalance';
import {
    buildCanonicalOutflowBuckets,
    type CanonicalExpenseLine,
    type CanonicalInvoiceBundle
} from '../presentation/financeCanonicalLedger';
import { expenseInvoiceLineAppearsPaid } from '../dinheiro/domain/expenseLedgerBuckets';
import { expenseRowDisplayDate } from '../../lib/filterExpensesInPeriod';
import {
    expenseListDisplayDueDate,
    expenseListDisplayLabelDate,
    resolveCreditBillingDays
} from '@motor/dinheiro/expense-list-period.js';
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
    getInstallmentDueDates,
    isCardFaturaLinkedSubscription,
    isInstallmentDuePaidForCashOut
} from '@motor/dinheiro/credit-installments.js';
import { movementDateToJsDate } from '@motor/dinheiro/movement-date.js';
import {
    parseWalletReadCivilYear,
    parseWalletReadPeriod,
    parseWalletReadThroughDay,
    type BuildFinanceWalletReadParams
} from '../wallet/financeWalletReadParams';

export const FINANCE_INVOICES_READ_PRESENTATION_VERSION = 2 as const;

export type BuildFinanceInvoicesReadParams = BuildFinanceWalletReadParams;

export type InvoiceReadInstallment = {
    index: number;
    total: number;
    due: string | null;
    dueDataAvailable: boolean;
    amount: string;
    payment: { status: 'paid' | 'pending'; isPaid: boolean };
};

export type InvoiceReadAmounts = {
    billedNet: string;
    billedGross: string;
    purchaseTotal: string;
};

export type InvoiceReadPurchaseDates = CanonicalExpenseLine['dates'] & {
    cardInvoiceDueInCompetence: string | null;
    cardInvoiceDueInCompetenceDataAvailable: boolean;
    listDisplay: string | null;
    listDisplayDataAvailable: boolean;
    periodParcelDue: string | null;
    periodParcelDueDataAvailable: boolean;
    subscriptionNextCycleDue: string | null;
    subscriptionNextCycleDueDataAvailable: boolean;
};

export type InvoiceReadPurchase = Omit<CanonicalExpenseLine, 'dates'> & {
    baseExpenseId: string;
    installmentIndexInPeriod: number | null;
    installmentCountEffective: number | null;
    subscriptionOnCard: boolean;
    installments: InvoiceReadInstallment[];
    amounts: InvoiceReadAmounts;
    dates: InvoiceReadPurchaseDates;
    /** Pagamento na fatura (`expenseInvoiceLineAppearsPaid`). */
    invoicePayment: { status: 'paid' | 'pending'; isPaid: boolean };
    /** Pagamento na lista Saídas (`expenseRowAppearsPaid` / liquidação listada). */
    listPayment: { status: 'paid' | 'pending'; isPaid: boolean };
};

export type InvoiceReadBundle = CanonicalInvoiceBundle & {
    cardName: string;
    linkedAccountId: string | null;
    billing: { closeDay: number | null; dueDay: number | null };
    limit: string;
    invoiceAmountInPeriod: string;
    availableCredit: string;
    /** Paridade web: fatura paga ou pendente (`bundle.payment` / `summary.isPaid`). */
    invoiceStatus: 'paid' | 'pending';
    /** Igual a `invoiceStatus` — não usar `partial` no cabeçalho. */
    aggregateStatus: 'paid' | 'pending';
    lineSettlementOnInvoice: { paidCount: number; pendingCount: number; mixed: boolean };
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
        semantics: {
            bucketAmount: 'soma líquida v2 (presentation) — pode divergir 0,01 da soma linha a linha arredondada';
            bucketAmountFromRoundedLines: 'soma dos amounts já em 2 casas — paridade cabeçalho Saídas';
            bucketOnInvoice: 'facetas por invoicePayment (pagamento na fatura agregada)';
            bucketOnListPayment: 'facetas por listPayment (status da lista / liquidação exibida)';
            invoiceStatus: 'paid | pending — paridade fatura pendente na web';
            datesPeriodParcelDue: 'expenseListDisplayDueDate — vencimento da ocorrência no período';
            datesListDisplay: 'expenseListDisplayLabelDate — data exibida na tabela Saídas';
            datesCardInvoiceDueInCompetence: 'vencimento civil do cartão nesta competência (cabeçalho fatura)';
            datesSubscriptionNextCycleDue: 'próximo vencimento de ciclo (assinatura); pode ser mês seguinte';
        };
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
        amountFromRoundedLines: string;
        count: number;
        onInvoice: {
            paid: InvoiceReadBucketFacet;
            pending: InvoiceReadBucketFacet;
            partial: InvoiceReadBucketFacet;
        };
        onListPayment: {
            paid: InvoiceReadBucketFacet;
            pending: InvoiceReadBucketFacet;
            partial: InvoiceReadBucketFacet;
        };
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

function bucketFacetsFromPurchases(
    purchases: InvoiceReadPurchase[],
    pickPaid: (p: InvoiceReadPurchase) => boolean
): {
    paid: InvoiceReadBucketFacet;
    pending: InvoiceReadBucketFacet;
    partial: InvoiceReadBucketFacet;
} {
    let paid = 0;
    let pending = 0;
    let paidCount = 0;
    let pendingCount = 0;
    for (const p of purchases) {
        const v = parseFloat(p.amounts.billedNet) || 0;
        if (pickPaid(p)) {
            paid += v;
            paidCount += 1;
        } else {
            pending += v;
            pendingCount += 1;
        }
    }
    return {
        paid: { amount: canonicalMoneyAmount(roundMoneyHalfUp(paid)), count: paidCount },
        pending: { amount: canonicalMoneyAmount(roundMoneyHalfUp(pending)), count: pendingCount },
        partial: { amount: canonicalMoneyAmount(0), count: 0, dataAvailable: false }
    };
}

function subscriptionNextCycleDue(
    expense: Movement,
    account: Account | undefined
): { iso: string | null; dataAvailable: boolean } {
    if (!account) return { iso: null, dataAvailable: false };
    const { closeDay, dueDay } = resolveCreditBillingDays(account);
    if (dueDay == null) return { iso: null, dataAvailable: false };
    const purchase = movementDateToJsDate(expense.date);
    if (Number.isNaN(purchase.getTime())) return { iso: null, dataAvailable: false };
    const n = creditCardAssinaturaEffectiveInstallmentCount(expense, account);
    const dues = getInstallmentDueDates(purchase, n, closeDay, dueDay);
    if (!dues[0] || Number.isNaN(dues[0].getTime())) return { iso: null, dataAvailable: false };
    return civilDayFromDate(dues[0]);
}

function buildInstallmentSchedule(
    expense: Movement,
    account: Account | undefined,
    userProfile: FinanceData['userProfile'],
    now: Date
): InvoiceReadInstallment[] {
    if (!account) return [];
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
    cardInvoiceDue: { iso: string | null; dataAvailable: boolean },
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
    const listPeriod = { startDate, endDate };
    const appearsPaidOnInvoice = expenseInvoiceLineAppearsPaid(
        expense,
        accountById,
        displayDateIso,
        data.userProfile,
        data.userExpenses,
        undefined,
        listPeriod,
        now
    );
    const listLabel = expenseListDisplayLabelDate(expense, account, startDate, endDate);
    const periodParcel = expenseListDisplayDueDate(expense, account, startDate, endDate);
    const listLabelDay = civilDayFromDate(listLabel);
    const periodParcelDay = civilDayFromDate(periodParcel);
    const subNext = subscriptionOnCardLine(expense, account)
        ? subscriptionNextCycleDue(expense, account)
        : { iso: null, dataAvailable: false };

    const tableRow = isExpenseInstallmentTableRow(expense) ? expense : null;
    let installmentIndexInPeriod: number | null = null;
    if (tableRow?.__instParcelIndex != null) {
        installmentIndexInPeriod = tableRow.__instParcelIndex;
    } else if (account) {
        const meta = getCreditInstallmentIndexDueInMonthKey(expense, account, monthKey);
        installmentIndexInPeriod = meta?.index ?? null;
    }
    const nEff =
        account != null
            ? creditCardAssinaturaEffectiveInstallmentCount(expense, account)
            : line.installmentCount;
    const installments = buildInstallmentSchedule(expense, account, data.userProfile, now);
    const purchaseTotal = Number(expense.amount) || 0;

    const { dates: _lineDates, ...lineRest } = line;

    return {
        ...lineRest,
        baseExpenseId: baseExpenseId(line.id),
        installmentIndexInPeriod,
        installmentCountEffective: nEff != null ? Number(nEff) : line.installmentCount,
        subscriptionOnCard: subscriptionOnCardLine(expense, account),
        installments,
        amounts: {
            billedNet: line.amount,
            billedGross: line.grossAmount,
            purchaseTotal: canonicalMoneyAmount(roundMoneyHalfUp(purchaseTotal))
        },
        dates: {
            ...line.dates,
            cardInvoiceDueInCompetence: cardInvoiceDue.iso,
            cardInvoiceDueInCompetenceDataAvailable: cardInvoiceDue.dataAvailable,
            listDisplay: listLabelDay.iso,
            listDisplayDataAvailable: listLabelDay.dataAvailable,
            periodParcelDue: periodParcelDay.iso,
            periodParcelDueDataAvailable: periodParcelDay.dataAvailable,
            subscriptionNextCycleDue: subNext.iso,
            subscriptionNextCycleDueDataAvailable: subNext.dataAvailable
        },
        invoicePayment: {
            status: appearsPaidOnInvoice ? 'paid' : 'pending',
            isPaid: appearsPaidOnInvoice
        },
        listPayment: {
            status: line.payment.status,
            isPaid: line.payment.isPaid
        }
    };
}

function subscriptionOnCardLine(expense: Movement, account: Account | undefined): boolean {
    return Boolean(account && isCardFaturaLinkedSubscription(expense, account));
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

    const bundleDueByAccount = new Map<string, { iso: string | null; dataAvailable: boolean }>();
    for (const b of invoices.bundles) {
        bundleDueByAccount.set(String(b.accountId), {
            iso: b.dates.due,
            dataAvailable: b.dates.dueDataAvailable
        });
    }

    const purchases = invoices.lines.map((line) => {
        const cardDue =
            line.accountId != null
                ? (bundleDueByAccount.get(String(line.accountId)) ?? {
                      iso: null,
                      dataAvailable: false
                  })
                : { iso: null, dataAvailable: false };
        return enrichPurchase(
            line,
            data,
            monthKey,
            monthIndex,
            civilYear,
            internalPeriod,
            expenseById,
            accountById,
            cardDue,
            now
        );
    });
    const purchaseById = new Map(purchases.map((p) => [p.id, p]));

    const amountFromRoundedLines = canonicalMoneyAmount(
        roundMoneyHalfUp(
            purchases.reduce((s, p) => s + (parseFloat(p.amounts.billedNet) || 0), 0)
        )
    );

    const bundles: InvoiceReadBundle[] = invoices.bundles.map((bundle) => {
        const card = accounts.find((a) => String(a.id) === String(bundle.accountId));
        const limitNum = card && Number.isFinite(Number(card.limit)) ? Number(card.limit) : 0;
        const invoiceNum = card ? creditCardDueAmount(card, data, civilYear, monthIndex) : 0;
        const available = Math.max(0, limitNum - invoiceNum);
        const purchaseIds = bundle.lineIds.map(String);
        const bundlePurchases = purchaseIds
            .map((id) => purchaseById.get(id))
            .filter((p): p is InvoiceReadPurchase => Boolean(p));
        const paidOnInvoice = bundlePurchases.filter((p) => p.invoicePayment.isPaid).length;
        const pendingOnInvoice = bundlePurchases.filter((p) => !p.invoicePayment.isPaid).length;
        const invoiceStatus: 'paid' | 'pending' = bundle.payment.isPaid ? 'paid' : 'pending';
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
            invoiceStatus,
            aggregateStatus: invoiceStatus,
            lineSettlementOnInvoice: {
                paidCount: paidOnInvoice,
                pendingCount: pendingOnInvoice,
                mixed: paidOnInvoice > 0 && pendingOnInvoice > 0
            },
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
            competenceMonthKey: monthKey,
            semantics: {
                bucketAmount:
                    'soma líquida v2 (presentation) — pode divergir 0,01 da soma linha a linha arredondada',
                bucketAmountFromRoundedLines:
                    'soma dos amounts já em 2 casas — paridade cabeçalho Saídas',
                bucketOnInvoice: 'facetas por invoicePayment (pagamento na fatura agregada)',
                bucketOnListPayment: 'facetas por listPayment (status da lista / liquidação exibida)',
                invoiceStatus: 'paid | pending — paridade fatura pendente na web',
                datesPeriodParcelDue: 'expenseListDisplayDueDate — vencimento da ocorrência no período',
                datesListDisplay: 'expenseListDisplayLabelDate — data exibida na tabela Saídas',
                datesCardInvoiceDueInCompetence:
                    'vencimento civil do cartão nesta competência (cabeçalho fatura)',
                datesSubscriptionNextCycleDue:
                    'próximo vencimento de ciclo (assinatura); pode ser mês seguinte'
            }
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
            amountFromRoundedLines,
            count: invoices.count,
            onInvoice: bucketFacetsFromPurchases(purchases, (p) => p.invoicePayment.isPaid),
            onListPayment: bucketFacetsFromPurchases(purchases, (p) => p.listPayment.isPaid)
        },
        bundles,
        purchases
    };
}