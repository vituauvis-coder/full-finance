/** Chave de contexto UI — nunca reutilizar presentation de outro uid/competência. */
export function presentationReadContextKey(
    enabled: boolean,
    userId: string | undefined,
    webPeriod: string,
    civilYear: number
): string {
    if (!enabled || !userId) return '';
    return `${String(userId).trim()}|${String(webPeriod).trim()}|${civilYear}`;
}

export type PresentationReadBound<T> = {
    contextKey: string;
    loading: boolean;
    error: string | null;
    presentation: T | null;
};

export function pickPresentationReadForContext<T>(
    bound: PresentationReadBound<T>,
    activeKey: string
): PresentationReadBound<T> {
    if (!activeKey || bound.contextKey !== activeKey) {
        return {
            contextKey: activeKey,
            loading: Boolean(activeKey),
            error: null,
            presentation: null
        };
    }
    return bound;
}