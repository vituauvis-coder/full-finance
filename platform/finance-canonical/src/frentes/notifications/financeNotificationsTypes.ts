export type NotificationReadState = 'unread' | 'read' | 'not_applicable';

export type NotificationFamily = 'persisted' | 'derived' | 'action';

export type NotificationItemRole = 'action_required' | 'informational' | 'commitment';

export type NotificationNavigation = {
    target: 'invoice' | 'expense' | 'split' | 'statement' | 'cofrinhos' | 'dashboard' | 'calendar' | 'gain';
    ids: Record<string, string>;
};

export type NotificationFeedItem = {
    id: string;
    family: NotificationFamily;
    kind: string;
    role: NotificationItemRole;
    title: string;
    body: string;
    priority: number;
    /** ISO date (YYYY-MM-DD) — due ou createdAt civil. */
    createdAt: string;
    readState: NotificationReadState;
    splitRequestId?: string;
    navigation?: NotificationNavigation;
};

/** Antes de deduplicação / ordenação final. */
export type NotificationFeedItemDraft = NotificationFeedItem;