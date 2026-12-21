/**
 * Fase 5.7 — Feed read-only de notificações e compromissos (Web × Apple).
 */
import type { Account, FinanceData } from '../../lib/types/finance';
import { isCreditCardType } from '../../lib/accounts';
import { buildPendingCashOutItems } from '@legacy/js/features/finance/pending-cash-outs.js';
import { buildFinanceInvoicesReadPresentation } from '../invoices/financeInvoicesReadPresentation';
import {
    buildCofrinhoAlerts,
    buildInvoiceDueAlerts,
    buildSpendingAlerts,
    DEFAULT_INVOICE_HORIZON_DAYS
} from './headerNotificationsDerivation';
import {
    civilDateKeyFromField,
    civilDateKeyFromInstant,
    civilPartsInRecife,
    daysBetweenCivil,
    formatMoneyBrl,
    formatPtBrDate,
    NOTIFICATION_TIME_ZONE,
    parseIsoDateKey,
    startOfCivilDayRecife
} from './notificationCivilTime';
import { buildUpcomingCommitmentsFromOfficialLedger } from './notificationsUpcomingFromLedger';
import type {
    NotificationFeedItem,
    NotificationFeedItemDraft
} from './financeNotificationsTypes';
import type { BuildFinanceNotificationsReadParams } from './financeNotificationsReadParams';
import {
    assertBellCountCoherent,
    filterParcelDueAgainstInvoiceAlerts,
    filterPersistedAgainstSplitActions
} from './notificationFeedDedup';

export const FINANCE_NOTIFICATIONS_READ_PRESENTATION_VERSION = 1 as const;

type PersistedRow = {
    id: string;
    userId?: string;
    kind?: string;
    title?: string;
    detail?: string;
    readAt?: string | null;
    createdAt?: string;
};

function normalizeStatus(s: string | undefined): string {
    return String(s ?? '').trim().toUpperCase();
}

function persistedReadState(readAt: unknown): 'unread' | 'read' {
    if (readAt == null || readAt === '') return 'unread';
    return 'read';
}

function accountByIdMap(accounts: Account[]): Map<string, Account> {
    return new Map((accounts ?? []).map((a) => [String(a.id), a]));
}

function mergeUniqueById(items: NotificationFeedItemDraft[]): NotificationFeedItem[] {
    const map = new Map<string, NotificationFeedItemDraft>();
    for (const it of items) {
        if (!map.has(it.id)) map.set(it.id, it);
    }
    return [...map.values()].map((it) => ({ ...it }));
}

function sortFeed(items: NotificationFeedItem[]): NotificationFeedItem[] {
    return [...items].sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        if (a.readState !== b.readState) {
            if (a.readState === 'unread') return -1;
            if (b.readState === 'unread') return 1;
        }
        return b.createdAt.localeCompare(a.createdAt);
    });
}

function countsTowardBell(item: NotificationFeedItem): boolean {
    if (item.readState === 'read') return false;
    return true;
}

function computeBellCount(
    persisted: NotificationFeedItem[],
    derivedAlerts: NotificationFeedItem[],
    actionRequired: NotificationFeedItem[]
): number {
    return [...persisted, ...derivedAlerts, ...actionRequired].filter(countsTowardBell).length;
}

function buildPersistedNotifications(
    data: FinanceData,
    userId: string
): NotificationFeedItemDraft[] {
    const rows = (data.userNotifications ?? []) as PersistedRow[];
    const out: NotificationFeedItemDraft[] = [];
    for (const n of rows) {
        if (!n?.id) continue;
        if (String(n.userId ?? userId) !== String(userId)) continue;
        const kind = String(n.kind ?? 'unknown');
        const readState = persistedReadState(n.readAt);
        let role: NotificationFeedItemDraft['role'] = 'informational';
        if (kind === 'split_payer_confirmed') {
            role = 'informational';
        }
        out.push({
            id: `persisted:${n.id}`,
            family: 'persisted',
            kind,
            role,
            title: String(n.title ?? 'Notificação'),
            body: String(n.detail ?? ''),
            priority: kind === 'split_payer_confirmed' ? 0 : 2,
            createdAt: civilDateKeyFromField(n.createdAt ?? n.readAt, undefined),
            readState,
            navigation:
                kind === 'split_payer_confirmed'
                    ? { target: 'statement', ids: { focus: 'gains' } }
                    : undefined
        });
    }
    return out;
}

function buildSplitNotifications(
    data: FinanceData,
    currency: string
): { action: NotificationFeedItemDraft[]; derived: NotificationFeedItemDraft[] } {
    const action: NotificationFeedItemDraft[] = [];
    const derived: NotificationFeedItemDraft[] = [];
    const incoming = data.expenseSplitRequests?.incoming ?? [];
    const outgoing = data.expenseSplitRequests?.outgoing ?? [];

    for (const s of incoming) {
        if (!s?.id) continue;
        const status = normalizeStatus(s.status);
        if (status === 'PENDING') {
            const name = s.requester?.name || 'Um usuário';
            const desc = s.sourceExpense?.description || 'Compra';
            const amount = Number(s.amount) || Number(s.sourceExpense?.amount) || 0;
            action.push({
                id: `action:split-incoming:${s.id}`,
                family: 'action',
                kind: 'split_pending_incoming',
                role: 'action_required',
                title: 'Divisão de saída pendente',
                body: `${name} pediu para dividir ${formatMoneyBrl(amount, currency)} · ${desc}`,
                priority: 0,
                createdAt: civilDateKeyFromField(s.createdAt, undefined),
                readState: 'not_applicable',
                splitRequestId: String(s.id),
                navigation: { target: 'split', ids: { splitRequestId: String(s.id) } }
            });
        }
    }

    for (const s of outgoing) {
        if (!s?.id) continue;
        const status = normalizeStatus(s.status);
        if (status === 'PENDING') {
            derived.push({
                id: `derived:split-outgoing:${s.id}`,
                family: 'derived',
                kind: 'split_pending_outgoing',
                role: 'informational',
                title: 'Compartilhamento enviado',
                body: 'Aguardando resposta do outro usuário.',
                priority: 3,
                createdAt: civilDateKeyFromField(s.createdAt, undefined),
                readState: 'not_applicable',
                splitRequestId: String(s.id),
                navigation: { target: 'split', ids: { splitRequestId: String(s.id) } }
            });
        }
    }

    return { action, derived };
}

function buildCashOutActions(
    data: FinanceData,
    now: Date
): NotificationFeedItemDraft[] {
    const items = buildPendingCashOutItems(
        data.userAccounts,
        data.userExpenses,
        data.userProfile,
        now
    ) as {
        expenseId: string;
        periodKey: string;
        title: string;
        detail: string;
        amount: number;
    }[];

    if (items.length === 0) return [];

    if (items.length === 1) {
        const it = items[0];
        return [
            {
                id: `action:cash-out:${it.expenseId}:${it.periodKey}`,
                family: 'action',
                kind: 'cash_out_confirm',
                role: 'action_required',
                title: 'Pagamento a confirmar',
                body: `${it.title} — confirme no extrato (ícone de check na linha).`,
                priority: 1,
                createdAt: civilDateKeyFromField(it.periodKey, now),
                readState: 'not_applicable',
                navigation: {
                    target: 'statement',
                    ids: { expenseId: String(it.expenseId), periodKey: it.periodKey }
                }
            }
        ];
    }

    return [
        {
            id: `action:cash-out:aggregate`,
            family: 'action',
            kind: 'cash_out_confirm',
            role: 'action_required',
            title: `${items.length} pagamentos a confirmar`,
            body: 'Confirme no extrato do painel — ícone de check na linha do lançamento.',
            priority: 1,
            createdAt: civilDateKeyFromInstant(now),
            readState: 'not_applicable',
            navigation: { target: 'statement', ids: {} }
        }
    ];
}

function buildParcelAndRecurrenceDueAlerts(
    data: FinanceData,
    now: Date,
    horizonDays: number
): NotificationFeedItemDraft[] {
    const civil = civilPartsInRecife(now);
    const period = `month-${civil.monthIndex + 1}`;
    const invoices = buildFinanceInvoicesReadPresentation(data, {
        period,
        civilYear: civil.year,
        now
    });
    const today = startOfCivilDayRecife(now);
    const out: NotificationFeedItemDraft[] = [];
    const currency = String(data.userProfile?.currency ?? 'BRL');
    const seen = new Set<string>();

    for (const p of invoices.purchases) {
        if (p.listPayment.isPaid) continue;
        const dueIso = p.dates.periodParcelDue;
        if (!p.dates.periodParcelDueDataAvailable || !dueIso) continue;
        const due = parseIsoDateKey(dueIso);
        if (!due) continue;
        const days = daysBetweenCivil(today, due);
        if (days < 0 || days > horizonDays) continue;
        const cardKey = p.accountId ? String(p.accountId) : 'none';
        const dedupeKey = `${p.id}:${dueIso}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        out.push({
            id: `derived:due:${p.id}:${dueIso}`,
            family: 'derived',
            kind: p.installmentCountEffective != null && p.installmentCountEffective >= 2 ? 'installment_due' : 'expense_due',
            role: 'informational',
            title: p.description || 'Compromisso financeiro',
            body: `Vencimento ${formatPtBrDate(due)} · ${formatMoneyBrl(parseFloat(p.amounts.billedNet) || 0, currency)}`,
            priority: days <= 2 ? 0 : 2,
            createdAt: dueIso,
            readState: 'not_applicable',
            navigation: {
                target: isCreditCardType(
                    accountByIdMap(data.userAccounts).get(String(p.accountId ?? ''))?.type
                )
                    ? 'invoice'
                    : 'expense',
                ids: {
                    expenseId: String(p.baseExpenseId || p.id),
                    accountId: cardKey
                }
            }
        });
    }

    return out;
}

export type FinanceNotificationsReadPresentation = {
    meta: {
        version: typeof FINANCE_NOTIFICATIONS_READ_PRESENTATION_VERSION;
        timeZone: typeof NOTIFICATION_TIME_ZONE;
        generatedAt: string;
        horizonDays: number;
        upcomingLimit: number;
        bellCountSemantics: string;
        unreadPersistedCountSemantics: string;
        legacySpendingAlerts: 'disabled' | 'enabled';
        perf?: { presentationMs?: number };
    };
    bellCount: number;
    unreadPersistedCount: number;
    /** Itens que entram no sino (= `bellCount`, explícito para clientes). */
    bandejaEligibleCount: number;
    sections: {
        persisted: NotificationFeedItem[];
        derivedAlerts: NotificationFeedItem[];
        actionRequired: NotificationFeedItem[];
        upcomingCommitments: NotificationFeedItem[];
    };
};

export function buildFinanceNotificationsReadPresentation(
    data: FinanceData,
    params: BuildFinanceNotificationsReadParams = {}
): FinanceNotificationsReadPresentation {
    const t0 = Date.now();
    const now = params.now ?? new Date();
    const horizonDays = params.horizonDays ?? DEFAULT_INVOICE_HORIZON_DAYS;
    const includeUpcoming = params.includeUpcoming !== false;
    const upcomingLimit = params.upcomingLimit ?? 4;
    const includeLegacySpending = params.includeLegacySpendingAlerts === true;
    const userId = String(data.userProfile?.id ?? '').trim();
    const currency = String(data.userProfile?.currency ?? 'BRL');

    const persistedRaw = buildPersistedNotifications(data, userId);
    const splitParts = buildSplitNotifications(data, currency);
    const cashOut = buildCashOutActions(data, now);
    const actionRequired = mergeUniqueById([...splitParts.action, ...cashOut]);

    const persistedFiltered = filterPersistedAgainstSplitActions(persistedRaw, actionRequired);
    const invoiceAlerts = buildInvoiceDueAlerts(data, now, horizonDays);
    const cofrinhoAlerts = buildCofrinhoAlerts(data, now);
    const spendingAlerts = includeLegacySpending ? buildSpendingAlerts(data, now) : [];
    const parcelDueRaw = buildParcelAndRecurrenceDueAlerts(data, now, horizonDays);
    const parcelDue = filterParcelDueAgainstInvoiceAlerts(parcelDueRaw, invoiceAlerts);

    const derivedAlerts = mergeUniqueById([
        ...invoiceAlerts,
        ...cofrinhoAlerts,
        ...spendingAlerts,
        ...parcelDue,
        ...splitParts.derived
    ]);

    const persisted = sortFeed(mergeUniqueById(persistedFiltered));
    const derivedSorted = sortFeed(derivedAlerts);
    const actionSorted = sortFeed(actionRequired);

    const upcomingCommitments = includeUpcoming
        ? buildUpcomingCommitmentsFromOfficialLedger(data, now, horizonDays, upcomingLimit)
        : [];

    const unreadPersistedCount = persisted.filter((p) => p.readState === 'unread').length;
    const bellCount = computeBellCount(persisted, derivedSorted, actionSorted);
    assertBellCountCoherent(persisted, derivedSorted, actionSorted, bellCount);

    return {
        meta: {
            version: FINANCE_NOTIFICATIONS_READ_PRESENTATION_VERSION,
            timeZone: NOTIFICATION_TIME_ZONE,
            generatedAt: now.toISOString(),
            horizonDays,
            upcomingLimit,
            bellCountSemantics:
                'Itens em persisted (não lidos) + derivedAlerts + actionRequired com readState ≠ read; alertas informativos usam not_applicable e contam no sino (paridade React). upcomingCommitments não entra no bellCount.',
            unreadPersistedCountSemantics:
                'Somente linhas persistidas com readState unread — não inclui derivados nem ações.',
            legacySpendingAlerts: includeLegacySpending ? 'enabled' : 'disabled',
            perf: { presentationMs: Date.now() - t0 }
        },
        bellCount,
        bandejaEligibleCount: bellCount,
        unreadPersistedCount,
        sections: {
            persisted,
            derivedAlerts: derivedSorted,
            actionRequired: actionSorted,
            upcomingCommitments
        }
    };
}