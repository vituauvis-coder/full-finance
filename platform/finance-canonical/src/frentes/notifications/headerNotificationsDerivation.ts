/**
 * Derivação de alertas informativos — baseada em `header-notifications.js` (legado),
 * com exclusões e alinhamentos documentados vs `useHeaderComputedNotifications` (React).
 *
 * | Regra | Legado | React | v1 API |
 * |-------|--------|-------|--------|
 * | Fatura ≤14d | ciclo fatura + total ciclo | só `dueDay` civil | **ciclo** + `creditCardInvoiceTotalForDueDate` |
 * | Cofrinho pool pendente | mês atual | — | **mantido** (`listCofrinhoPoolPendingByMonth`) |
 * | Cofrinho vazio | — | buckets.length===0 | **mantido** (informativo) |
 * | Gasto elevado | categorias | omitido | **mantido** (legado ainda no painel clássico) |
 * | Cash-out | — | `listPendingCashOutForProfile` | **actionRequired** (não duplicar aqui) |
 * | Rateio | incoming no header | in+out computed | **splits** no builder principal |
 */
import type { Account, FinanceData, Movement } from '../../lib/types/finance';
import { isCreditCardType } from '../../lib/accounts';
import { movementDateToJsDate } from '@motor/dinheiro/movement-date.js';
import { listCofrinhoPoolPendingByMonth } from '../dinheiro/domain/cofrinhoPending';
import { buildFinanceInvoicesReadPresentation } from '../invoices/financeInvoicesReadPresentation';
import {
    civilDateKeyFromInstant,
    civilPartsInRecife,
    daysBetweenCivil,
    formatMoneyBrl,
    formatPtBrDate,
    startOfCivilDayRecife
} from './notificationCivilTime';
import type { NotificationFeedItemDraft } from './financeNotificationsTypes';

export const DEFAULT_INVOICE_HORIZON_DAYS = 14;

const MIN_MONTH_SPEND_FOR_SHARE = 350;
const CATEGORY_SHARE_THRESHOLD = 0.33;
const VS_AVG_MULTIPLIER = 1.45;
const MIN_AVG_BASE_FOR_COMPARE = 60;
const MAX_SPENDING_NOTIFICATIONS = 5;

/** Ciclo de faturamento com data de referência civil (corrige `getBillingCycle` preso a “hoje” local). */
export function getBillingCycleForReference(card: Account, reference: Date): { due: Date } {
    const civil = civilPartsInRecife(reference);
    const year = civil.year;
    const monthIndex = civil.monthIndex;
    const civilDay = civil.day;
    const closingDay = Number(card.closingDay ?? card.closeDay ?? 0) || 0;
    const dueDayNum = Number(card.dueDate ?? card.dueDay ?? 0) || 0;

    if (!closingDay || !dueDayNum) {
        const endOfMonth = startOfCivilDayRecife(new Date(Date.UTC(year, monthIndex + 1, 0, 12, 0, 0)));
        return { due: endOfMonth };
    }

    let due: Date;
    if (civilDay > closingDay) {
        due = startOfCivilDayRecife(new Date(Date.UTC(year, monthIndex + 1, dueDayNum, 12, 0, 0)));
    } else {
        due = startOfCivilDayRecife(new Date(Date.UTC(year, monthIndex, dueDayNum, 12, 0, 0)));
    }
    return { due };
}

function dateInCalendarMonth(dateField: unknown, year: number, monthIndex: number): boolean {
    const d = movementDateToJsDate(dateField);
    return d.getFullYear() === year && d.getMonth() === monthIndex;
}

function categorySumInMonth(
    expenses: Movement[],
    categoryLabel: string,
    year: number,
    monthIndex: number
): number {
    return expenses
        .filter(
            (e) =>
                !(e as { isCofrinho?: boolean }).isCofrinho &&
                String(e.category || 'Outros') === categoryLabel &&
                dateInCalendarMonth(e.date, year, monthIndex)
        )
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
}

export function buildInvoiceDueAlerts(
    data: FinanceData,
    now: Date,
    horizonDays: number
): NotificationFeedItemDraft[] {
    const accounts = data.userAccounts ?? [];
    const currency = String(data.userProfile?.currency ?? 'BRL');
    const today = startOfCivilDayRecife(now);
    const civil = civilPartsInRecife(now);
    const invoices = buildFinanceInvoicesReadPresentation(data, {
        period: `month-${civil.monthIndex + 1}`,
        civilYear: civil.year,
        now
    });
    const out: NotificationFeedItemDraft[] = [];

    for (const bundle of invoices.bundles) {
        if (bundle.aggregateStatus !== 'pending' && bundle.invoiceStatus !== 'pending') continue;
        const billTotal = parseFloat(bundle.invoiceAmountInPeriod) || 0;
        if (billTotal <= 0) continue;

        const card = accounts.find((a) => String(a.id) === String(bundle.accountId));
        if (!card || !isCreditCardType(card.type)) continue;

        const cycle = getBillingCycleForReference(card, now);
        if (cycle.due.getTime() < today.getTime()) continue;

        const daysUntil = daysBetweenCivil(today, cycle.due);
        if (daysUntil < 0 || daysUntil > horizonDays) continue;

        let dueText: string;
        if (daysUntil === 0) dueText = 'Vence hoje';
        else if (daysUntil === 1) dueText = 'Vence amanhã';
        else dueText = `Vence em ${daysUntil} dias`;

        const priority = daysUntil <= 2 ? 0 : 1;
        const dueIso = civilDateKeyFromInstant(cycle.due);
        out.push({
            id: `derived:invoice:${card.id}:${dueIso}`,
            family: 'derived',
            kind: 'invoice_due',
            role: 'informational',
            title: `Fatura · ${bundle.cardName ?? card.name ?? 'Cartão'}`,
            body: `${dueText} (${formatPtBrDate(cycle.due)}) · ${formatMoneyBrl(billTotal, currency)}`,
            priority,
            createdAt: dueIso,
            readState: 'not_applicable',
            navigation: {
                target: 'invoice',
                ids: { accountId: String(card.id) }
            }
        });
    }

    return out;
}

export function buildCofrinhoAlerts(
    data: FinanceData,
    now: Date
): NotificationFeedItemDraft[] {
    const currency = String(data.userProfile?.currency ?? 'BRL');
    const { yearMonth } = civilPartsInRecife(now);
    const out: NotificationFeedItemDraft[] = [];

    const buckets = data.cofrinhoBuckets ?? [];
    if (buckets.length === 0) {
        out.push({
            id: 'derived:cofrinho-empty',
            family: 'derived',
            kind: 'cofrinho_empty',
            role: 'informational',
            title: 'Cofrinhos',
            body: 'Você ainda não criou caixinhas de alocação.',
            priority: 4,
            createdAt: `${yearMonth}-01`,
            readState: 'not_applicable',
            navigation: { target: 'cofrinhos', ids: {} }
        });
    }

    const pendingMonths = listCofrinhoPoolPendingByMonth(data.userExpenses ?? []);
    const current = pendingMonths.find((p) => p.yearMonth === yearMonth);
    if (current && current.amount > 0) {
        out.push({
            id: `derived:cofrinho-pending:${yearMonth}`,
            family: 'derived',
            kind: 'cofrinho_allocation_pending',
            role: 'informational',
            title: 'Cofrinhos aguardando alocação',
            body: `${formatMoneyBrl(current.amount, currency)} para distribuir nas caixinhas.`,
            priority: 2,
            createdAt: `${yearMonth}-01`,
            readState: 'not_applicable',
            navigation: { target: 'cofrinhos', ids: { yearMonth } }
        });
    }

    return out;
}

export function buildSpendingAlerts(data: FinanceData, now: Date): NotificationFeedItemDraft[] {
    const expenses = data.userExpenses ?? [];
    const currency = String(data.userProfile?.currency ?? 'BRL');
    const civil = civilPartsInRecife(now);
    const y = civil.year;
    const mo = civil.monthIndex;

    const monthExpenses = expenses.filter(
        (e) => !(e as { isCofrinho?: boolean }).isCofrinho && dateInCalendarMonth(e.date, y, mo)
    );
    const totalMonth = monthExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const byCategory: Record<string, number> = {};
    monthExpenses.forEach((e) => {
        const c = String(e.category || 'Outros');
        byCategory[c] = (byCategory[c] ?? 0) + (Number(e.amount) || 0);
    });

    const spendingByCat = new Map<
        string,
        { title: string; body: string; priority: number }
    >();

    if (totalMonth >= MIN_MONTH_SPEND_FOR_SHARE) {
        Object.entries(byCategory).forEach(([cat, amt]) => {
            const share = amt / totalMonth;
            if (share >= CATEGORY_SHARE_THRESHOLD) {
                spendingByCat.set(cat, {
                    title: `Gasto elevado · ${cat}`,
                    body: `Esta categoria representa cerca de ${Math.round(share * 100)}% dos seus gastos no mês (${formatMoneyBrl(amt, currency)} de ${formatMoneyBrl(totalMonth, currency)}).`,
                    priority: 3
                });
            }
        });
    }

    Object.keys(byCategory).forEach((cat) => {
        const current = byCategory[cat];
        let sumPrev = 0;
        for (let back = 1; back <= 3; back++) {
            const d = new Date(y, mo - back, 1);
            sumPrev += categorySumInMonth(expenses, cat, d.getFullYear(), d.getMonth());
        }
        const avg = sumPrev / 3;
        if (avg < MIN_AVG_BASE_FOR_COMPARE) return;
        if (current <= VS_AVG_MULTIPLIER * avg) return;

        const extra = `Comparado à média dos três meses anteriores (~${formatMoneyBrl(avg, currency)}), o valor está bem acima.`;
        const existing = spendingByCat.get(cat);
        if (existing) {
            existing.body = `${existing.body} ${extra}`;
        } else {
            spendingByCat.set(cat, {
                title: `Acima da média · ${cat}`,
                body: `Total no mês: ${formatMoneyBrl(current, currency)}. ${extra}`,
                priority: 3
            });
        }
    });

    const ym = civil.yearMonth;
    return [...spendingByCat.values()].slice(0, MAX_SPENDING_NOTIFICATIONS).map((entry, i) => ({
        id: `derived:spending:${ym}:${i}:${entry.title}`,
        family: 'derived' as const,
        kind: 'spending_alert',
        role: 'informational' as const,
        title: entry.title,
        body: entry.body,
        priority: entry.priority,
        createdAt: `${ym}-01`,
        readState: 'not_applicable' as const,
        navigation: { target: 'dashboard', ids: {} }
    }));
}