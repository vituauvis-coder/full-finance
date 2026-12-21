/** Dev: `/api` via proxy. Prod: URL relativa na mesma origem; `VITE_API_URL` só se for outro host. */
function resolveApiBase(): string {
    if (import.meta.env.DEV) return '';
    const envUrl = String(import.meta.env.VITE_API_URL ?? '').trim();
    if (!envUrl) return '';
    if (typeof window === 'undefined') return envUrl.replace(/\/$/, '');
    try {
        const target = new URL(envUrl, window.location.href);
        if (target.origin === window.location.origin) return '';
    } catch {
        return '';
    }
    return envUrl.replace(/\/$/, '');
}

const API = resolveApiBase();

export class FinanceApiError extends Error {
    readonly status: number;
    readonly code?: string;
    readonly serverRevision?: number;

    constructor(message: string, status: number, code?: string, serverRevision?: number) {
        super(message);
        this.name = 'FinanceApiError';
        this.status = status;
        this.code = code;
        this.serverRevision = serverRevision;
    }

    get isStaleRevision() {
        return this.status === 412 || this.code === 'STALE_REVISION';
    }
}

function staleRevisionMessage(body: { error?: string; serverRevision?: number }) {
    const base =
        (typeof body.error === 'string' && body.error) ||
        'Este lançamento mudou em outro dispositivo ou aba. Recarregue a lista e tente de novo.';
    if (body.serverRevision != null) {
        return `${base} (revisão atual: ${body.serverRevision})`;
    }
    return base;
}

export async function apiFetch(path: string, init?: RequestInit) {
    const res = await fetch(`${API}${path}`, {
        ...init,
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            ...(init?.headers ?? {})
        }
    });
    if (!res.ok) {
        const text = await res.text();
        let body: { error?: string; code?: string; serverRevision?: number } = {};
        try {
            body = JSON.parse(text) as typeof body;
        } catch {
            const routeMissing = text.match(/Cannot (?:GET|POST|PUT|PATCH|DELETE) ([^\s<]+)/);
            if (routeMissing) {
                throw new Error(
                    'Servidor desatualizado — reinicie o back-end (npm run dev) e tente de novo.'
                );
            }
        }
        const code = typeof body.code === 'string' ? body.code : undefined;
        const message =
            res.status === 412 || code === 'STALE_REVISION'
                ? staleRevisionMessage(body)
                : (typeof body.error === 'string' && body.error) ||
                  (res.status === 404 ? 'Não encontrado' : res.statusText);
        throw new FinanceApiError(message, res.status, code, body.serverRevision);
    }
    return res.json();
}