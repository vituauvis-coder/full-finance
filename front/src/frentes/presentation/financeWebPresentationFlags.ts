/**
 * Fase 6 — flags independentes por superfície (rollback granular).
 * Dev: `localStorage` · build: `import.meta.env.VITE_FINANCE_WEB_*`
 */

const LS_RESUMO = 'finance.web.presentation.resumo';
const LS_ENTRADAS = 'finance.web.presentation.entradas';
const LS_SAIDAS = 'finance.web.presentation.saidas';

function readBool(envKey: string, localStorageKey: string): boolean {
    const env = String((import.meta.env as Record<string, string | undefined>)[envKey] ?? '')
        .trim()
        .toLowerCase();
    if (env === '1' || env === 'true' || env === 'yes') return true;
    if (env === '0' || env === 'false' || env === 'no') return false;
    if (typeof window === 'undefined') return false;
    try {
        const v = window.localStorage.getItem(localStorageKey);
        if (v === '1' || v === 'true') return true;
        if (v === '0' || v === 'false') return false;
    } catch {
        /* ignore */
    }
    return false;
}

/** Checkpoint 6.1 — KPIs do Resumo (dashboard). */
export function isFinanceWebPresentationResumoEnabled(): boolean {
    return readBool('VITE_FINANCE_WEB_PRESENTATION_RESUMO', LS_RESUMO);
}

/** Checkpoint 6.2 — ledger Entradas. */
export function isFinanceWebPresentationEntradasEnabled(): boolean {
    return readBool('VITE_FINANCE_WEB_PRESENTATION_ENTRADAS', LS_ENTRADAS);
}

/** Checkpoint 6.3 — ledger Saídas. */
export function isFinanceWebPresentationSaidasEnabled(): boolean {
    return readBool('VITE_FINANCE_WEB_PRESENTATION_SAIDAS', LS_SAIDAS);
}