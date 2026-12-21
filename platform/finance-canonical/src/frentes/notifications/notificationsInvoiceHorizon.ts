/**
 * Faturas e parcelas no horizonte — uma consulta 5.4 por competência civil abrangida.
 */
import type { FinanceData } from '../../lib/types/finance';
import { isCreditCardType } from '../../lib/accounts';
import {
    buildFinanceInvoicesReadPresentation,
    type FinanceInvoicesReadPresentation,
    type InvoiceReadPurchase
} from '../invoices/financeInvoicesReadPresentation';
import {
    civilMonthsInHorizon,
    daysBetweenCivil,
    formatMoneyBrl,
    formatPtBrDate,
    notificationHorizonDateKeys,
    parseIsoDateKey,
    startOfCivilDayRecife
} from './notificationCivilTime';
import type { NotificationFeedItemDraft } from './financeNotificationsTypes';

export function invoicePresentationsInHorizon(
    data: FinanceData,
    now: Date,
    horizonDays: number
): FinanceInvoicesReadPresentation[] {
    const months = civilMonthsInHorizon(now, horizonDays);
    return months.map(({ year, monthIndex }) =>
        buildFinanceInvoicesReadPresentation(data, {
            period: `month-${monthIndex + 1}`,
            civilYear: year,
            now
        })
    );
}

function accountByIdMap(accounts: FinanceData['userAccounts']): Map<string, NonNullable<FinanceData['userAccounts']>[0]> {
    return new Map((accounts ?? []).map((a) => [String(a.id), a]));
}

export function buildInvoiceDueAlerts(
    data: FinanceData,
    now: Date,
    horizonDays: number
): NotificationFeedItemDraft[] {
    const currency = String(data.userProfile?.currency ?? 'BRL');
    const today = startOfCivilDayRecife(now);
    const { todayKey, horizonEndKey } = notificationHorizonDateKeys(now, horizonDays);
    const out: NotificationFeedItemDraft[] = [];
    const seen = new Set<string>();
    const accounts = data.userAccounts ?? [];

    for (const pres of invoicePresentationsInHorizon(data, now, horizonDays)) {
        for (const bundle of pres.bundles) {
            if (bundle.invoiceStatus !== 'pending' && bundle.aggregateStatus !== 'pending') continue;
            const billTotal = parseFloat(bundle.invoiceAmountInPeriod) || 0;
            if (billTotal <= 0) continue;
            if (!bundle.dates.dueDataAvailable || !bundle.dates.due) continue;

            const dueIso = bundle.dates.due;
            if (dueIso < todayKey || dueIso > horizonEndKey) continue;

            const alertId = `derived:invoice:${bundle.accountId}:${dueIso}`;
            if (seen.has(alertId)) continue;
            seen.add(alertId);

            const card = accounts.find((a) => String(a.id) === String(bundle.accountId));
            if (!card || !isCreditCardType(card.type)) continue;

            const due = parseIsoDateKey(dueIso);
            if (!due) continue;
            const daysUntil = daysBetweenCivil(today, due);

            let dueText: string;
            if (daysUntil === 0) dueText = 'Vence hoje';
            else if (daysUntil === 1) dueText = 'Vence amanhã';
            else dueText = `Vence em ${daysUntil} dias`;

            const priority = daysUntil <= 2 ? 0 : 1;
            out.push({
                id: alertId,
                family: 'derived',
                kind: 'invoice_due',
                role: 'informational',
                title: `Fatura · ${bundle.cardName ?? card.name ?? 'Cartão'}`,
                body: `${dueText} (${formatPtBrDate(due)}) · ${formatMoneyBrl(billTotal, currency)}`,
                priority,
                createdAt: dueIso,
                readState: 'not_applicable',
                navigation: {
                    target: 'invoice',
                    ids: { accountId: String(card.id) }
                }
            });
        }
    }

    return out;
}

export function buildParcelDueAlertsFromInvoicesInHorizon(
    data: FinanceData,
    now: Date,
    horizonDays: number
): NotificationFeedItemDraft[] {
    const { todayKey, horizonEndKey } = notificationHorizonDateKeys(now, horizonDays);
    const today = startOfCivilDayRecife(now);
    const out: NotificationFeedItemDraft[] = [];
    const currency = String(data.userProfile?.currency ?? 'BRL');
    const seen = new Set<string>();
    const accountMap = accountByIdMap(data.userAccounts);

    const emitForPurchase = (p: InvoiceReadPurchase) => {
        if (p.listPayment.isPaid) return;
        const dueIso = p.dates.periodParcelDue;
        if (!p.dates.periodParcelDueDataAvailable || !dueIso) return;
        if (dueIso < todayKey || dueIso > horizonEndKey) return;
        const due = parseIsoDateKey(dueIso);
        if (!due) return;
        const days = daysBetweenCivil(today, due);
        const cardKey = p.accountId ? String(p.accountId) : 'none';
        const dedupeKey = `${p.id}:${dueIso}`;
        if (seen.has(dedupeKey)) return;
        seen.add(dedupeKey);
        out.push({
            id: `derived:due:${p.id}:${dueIso}`,
            family: 'derived',
            kind:
                p.installmentCountEffective != null && p.installmentCountEffective >= 2
                    ? 'installment_due'
                    : 'expense_due',
            role: 'informational',
            title: p.description || 'Compromisso financeiro',
            body: `Vencimento ${formatPtBrDate(due)} · ${formatMoneyBrl(parseFloat(p.amounts.billedNet) || 0, currency)}`,
            priority: days <= 2 ? 0 : 2,
            createdAt: dueIso,
            readState: 'not_applicable',
            navigation: {
                target: isCreditCardType(accountMap.get(String(p.accountId ?? ''))?.type)
                    ? 'invoice'
                    : 'expense',
                ids: {
                    expenseId: String(p.baseExpenseId || p.id),
                    accountId: cardKey
                }
            }
        });
    };

    for (const pres of invoicePresentationsInHorizon(data, now, horizonDays)) {
        for (const p of pres.purchases) emitForPurchase(p);
    }

    return out;
}