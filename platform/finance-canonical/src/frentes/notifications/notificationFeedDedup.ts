import type { NotificationFeedItem, NotificationFeedItemDraft } from './financeNotificationsTypes';

/** Rateio pendente oficial vem do bundle (`actionRequired`); não duplicar com persistidas legadas. */
export function filterPersistedAgainstSplitActions(
    persisted: NotificationFeedItemDraft[],
    actionRequired: NotificationFeedItemDraft[]
): NotificationFeedItemDraft[] {
    const hasIncomingPending = actionRequired.some((a) => a.kind === 'split_pending_incoming');
    if (!hasIncomingPending) return persisted;
    return persisted.filter((p) => {
        const k = String(p.kind ?? '').toLowerCase();
        return k !== 'split_request' && k !== 'split_pending';
    });
}

/** Fatura agregada no horizonte — não repetir cada compra do cartão no mesmo vencimento. */
export function filterParcelDueAgainstInvoiceAlerts(
    parcelDue: NotificationFeedItemDraft[],
    invoiceAlerts: NotificationFeedItemDraft[]
): NotificationFeedItemDraft[] {
    const aggregateDue = new Set<string>();
    for (const inv of invoiceAlerts) {
        if (inv.kind !== 'invoice_due') continue;
        const parts = inv.id.split(':');
        if (parts.length >= 4) {
            aggregateDue.add(`${parts[2]}:${parts[3]}`);
        }
    }
    if (aggregateDue.size === 0) return parcelDue;
    return parcelDue.filter((row) => {
        const accountId = row.navigation?.ids?.accountId;
        const dueIso = row.createdAt;
        if (!accountId || !dueIso) return true;
        return !aggregateDue.has(`${accountId}:${dueIso}`);
    });
}

export function expenseIdsFromDueAlerts(alerts: NotificationFeedItemDraft[]): Set<string> {
    const ids = new Set<string>();
    for (const row of alerts) {
        const eid = row.navigation?.ids?.expenseId;
        if (eid) ids.add(String(eid));
    }
    return ids;
}

export function assertBellCountCoherent(
    persisted: NotificationFeedItem[],
    derivedAlerts: NotificationFeedItem[],
    actionRequired: NotificationFeedItem[],
    bellCount: number
): void {
    const eligible = [...persisted, ...derivedAlerts, ...actionRequired].filter(
        (item) => item.readState !== 'read'
    );
    if (eligible.length !== bellCount) {
        throw new Error(
            `bellCount incoerente: esperado ${eligible.length}, obteve ${bellCount}`
        );
    }
}