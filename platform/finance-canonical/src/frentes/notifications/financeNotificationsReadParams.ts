export type BuildFinanceNotificationsReadParams = {
    horizonDays?: number;
    includeUpcoming?: boolean;
    upcomingLimit?: number;
    /** Testes e homolog — default `new Date()`. */
    now?: Date;
    /**
     * Gastos elevados (legado `header-notifications.js`) — **desligado** por padrão até confirmação de produto.
     * Habilitar só com `FINANCE_NOTIFICATIONS_LEGACY_SPENDING=1` no Node.
     */
    includeLegacySpendingAlerts?: boolean;
};

export function parseNotificationsHorizonDays(raw: unknown, fallback = 14): number {
    if (raw == null || raw === '') return fallback;
    const n = parseInt(String(raw), 10);
    if (!Number.isFinite(n) || n < 1 || n > 60) {
        throw new Error('horizonDays inválido (1–60)');
    }
    return n;
}

export function parseNotificationsUpcomingLimit(raw: unknown, fallback = 4): number {
    if (raw == null || raw === '') return fallback;
    const n = parseInt(String(raw), 10);
    if (!Number.isFinite(n) || n < 1 || n > 20) {
        throw new Error('upcomingLimit inválido (1–20)');
    }
    return n;
}

export function parseIncludeUpcoming(raw: unknown, fallback = true): boolean {
    if (raw == null || raw === '') return fallback;
    const s = String(raw).trim().toLowerCase();
    if (s === '0' || s === 'false' || s === 'no') return false;
    if (s === '1' || s === 'true' || s === 'yes') return true;
    throw new Error('includeUpcoming inválido');
}

export function parseReferenceAtQuery(raw: unknown): Date | undefined {
    if (raw == null || String(raw).trim() === '') return undefined;
    const d = new Date(String(raw));
    if (Number.isNaN(d.getTime())) throw new Error('referenceAt inválido');
    return d;
}

export function buildNotificationsReadParamsFromQuery(query: Record<string, unknown>): BuildFinanceNotificationsReadParams {
    return {
        horizonDays: parseNotificationsHorizonDays(query.horizonDays),
        includeUpcoming: parseIncludeUpcoming(query.includeUpcoming),
        upcomingLimit: parseNotificationsUpcomingLimit(query.upcomingLimit),
        now: parseReferenceAtQuery(query.referenceAt)
    };
}