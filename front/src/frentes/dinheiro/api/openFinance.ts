import { apiFetch } from '../../../lib/http';

export type OpenFinanceStatus = {
    serverReady: boolean;
    canSync: boolean;
    linkedAccounts: { id: string; name: string }[];
};

export type OpenFinanceSyncResult = {
    year: number;
    monthIndex: number;
    created: number;
    skipped: number;
    fetched: number;
    accounts: { id: string; name: string }[];
};

export function fetchOpenFinanceStatus() {
    return apiFetch<OpenFinanceStatus>('/api/open-finance/status');
}

export function syncOpenFinanceExpenses(year: number, monthIndex: number) {
    return apiFetch<OpenFinanceSyncResult>('/api/open-finance/sync-expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ year, monthIndex })
    });
}

export type OpenFinanceSettings = {
    credentials: {
        hasUserCredentials: boolean;
        hasEnvFallback: boolean;
        activeSource: 'user' | 'env' | null;
        clientId: string | null;
        clientSecretMask: string | null;
    };
    linkableAccounts: {
        id: string;
        name: string;
        type: string;
        pluggyItemId: string | null;
        pluggyAccountId: string | null;
        linked: boolean;
    }[];
};

export function fetchOpenFinanceSettings() {
    return apiFetch<OpenFinanceSettings>('/api/open-finance/settings');
}

export function saveOpenFinanceCredentials(clientId: string, clientSecret: string) {
    return apiFetch<{ ok: boolean }>('/api/open-finance/credentials', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId, clientSecret })
    });
}

export function removeOpenFinanceCredentials() {
    return apiFetch<{ ok: boolean }>('/api/open-finance/credentials', { method: 'DELETE' });
}

export function testOpenFinanceCredentials(clientId: string, clientSecret: string) {
    return apiFetch<{ ok: boolean }>('/api/open-finance/credentials/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId, clientSecret })
    });
}

export function linkOpenFinanceAccount(
    accountId: string,
    pluggyItemId: string,
    pluggyAccountId: string
) {
    return apiFetch<{ ok: boolean }>(`/api/open-finance/accounts/${encodeURIComponent(accountId)}/link`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pluggyItemId, pluggyAccountId })
    });
}

export function unlinkOpenFinanceAccount(accountId: string) {
    return apiFetch<{ ok: boolean }>(
        `/api/open-finance/accounts/${encodeURIComponent(accountId)}/link`,
        { method: 'DELETE' }
    );
}

export type PluggyAutoLinkResult = {
    itemId: string;
    pluggyAccountsFound: number;
    linked: {
        pluggyAccountId: string;
        pluggyAccountName: string;
        localAccountId: string;
        localAccountName: string;
        score: number;
    }[];
    unmatched: {
        pluggyAccountId: string;
        pluggyAccountName: string;
        bestScore: number;
        bestLocalName: string | null;
    }[];
};

export function autoLinkOpenFinanceItem(itemId: string) {
    return apiFetch<PluggyAutoLinkResult>(
        `/api/open-finance/items/${encodeURIComponent(itemId.trim())}/auto-link`,
        { method: 'POST' }
    );
}

export type PluggyItemAccountsPreview = {
    itemId: string;
    pluggyAccounts: {
        id: string;
        name: string;
        type?: string;
        subtype?: string;
        number?: string;
    }[];
    suggestions: {
        pluggyAccountId: string;
        pluggyAccountName: string;
        localAccountId: string | null;
        localAccountName: string | null;
        score: number;
    }[];
};

export function fetchPluggyItemAccountsPreview(itemId: string) {
    return apiFetch<PluggyItemAccountsPreview>(
        `/api/open-finance/items/${encodeURIComponent(itemId.trim())}/accounts`
    );
}