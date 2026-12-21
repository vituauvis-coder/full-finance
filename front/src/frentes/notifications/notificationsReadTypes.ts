export type NotificationReadState = 'unread' | 'read' | 'not_applicable';

export type NotificationFeedItem = {
    id: string;
    family: 'persisted' | 'derived' | 'action';
    kind: string;
    role: string;
    title: string;
    body: string;
    priority: number;
    createdAt: string;
    readState: NotificationReadState;
    splitRequestId?: string;
    navigation?: {
        target: string;
        ids: Record<string, string | undefined>;
    };
};

export type FinanceNotificationsReadPresentation = {
    meta: {
        version: number;
        timeZone: string;
        generatedAt: string;
        horizonDays: number;
        upcomingLimit?: number;
    };
    bellCount: number;
    bandejaEligibleCount?: number;
    unreadPersistedCount: number;
    sections: {
        persisted: NotificationFeedItem[];
        derivedAlerts: NotificationFeedItem[];
        actionRequired: NotificationFeedItem[];
        upcomingCommitments: NotificationFeedItem[];
    };
};

export type NotificationsReadApiBody = {
    presentation: FinanceNotificationsReadPresentation;
    readOnlyMeta?: { readOnly?: boolean };
};

export type BandejaRow = {
    id: string;
    title: string;
    body: string;
    read: boolean;
    kind: string;
    priority: number;
    createdAt: string;
};

export function bandejaRowsFromPresentation(p: FinanceNotificationsReadPresentation): BandejaRow[] {
    const items = [
        ...p.sections.actionRequired,
        ...p.sections.derivedAlerts,
        ...p.sections.persisted
    ].filter((row) => row.readState !== 'read');
    items.sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        if (a.createdAt !== b.createdAt) return b.createdAt.localeCompare(a.createdAt);
        return a.title.localeCompare(b.title);
    });
    return items.map((row) => ({
        id: row.id,
        title: row.title,
        body: row.body,
        kind: row.kind,
        priority: row.priority,
        createdAt: row.createdAt,
        read: row.readState === 'read'
    }));
}