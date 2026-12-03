import { FormEvent, useCallback, useEffect, useState } from 'react';
import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { ProfileCard } from './ProfileCard';
import {
    autoLinkOpenFinanceItem,
    fetchOpenFinanceSettings,
    fetchPluggyItemAccountsPreview,
    linkOpenFinanceAccount,
    removeOpenFinanceCredentials,
    saveOpenFinanceCredentials,
    unlinkOpenFinanceAccount,
    type OpenFinanceSettings,
    type PluggyItemAccountsPreview
} from '../../dinheiro/api/openFinance';

export function ProfileOpenFinanceCard() {
    const [settings, setSettings] = useState<OpenFinanceSettings | null>(null);
    const [clientId, setClientId] = useState('');
    const [clientSecret, setClientSecret] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [itemId, setItemId] = useState('');
    const [editCreds, setEditCreds] = useState(false);
    const [manualOpen, setManualOpen] = useState(false);
    const [pluggyPreview, setPluggyPreview] = useState<PluggyItemAccountsPreview | null>(null);

    const reload = useCallback(async () => {
        const s = await fetchOpenFinanceSettings();
        setSettings(s);
        if (s.credentials.clientId) setClientId(s.credentials.clientId);
    }, []);

    useEffect(() => {
        void reload().catch((e) => {
            setMessage(e instanceof Error ? e.message : 'Erro ao carregar');
        });
    }, [reload]);

    const cred = settings?.credentials;
    const credsOk = Boolean(cred?.hasUserCredentials || cred?.activeSource);
    const accounts = settings?.linkableAccounts ?? [];
    const linked = accounts.filter((a) => a.linked);
    const canSync = credsOk && linked.length > 0;

    const subtitle = canSync
        ? 'Sync em Dinheiro → Saídas'
        : credsOk
          ? 'Item ID do Demo Pluggy'
          : 'Chaves do dashboard.pluggy.ai';

    async function onSaveCredentials(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        setMessage(null);
        try {
            await saveOpenFinanceCredentials(clientId.trim(), clientSecret.trim());
            setClientSecret('');
            setEditCreds(false);
            await reload();
            setMessage(null);
        } catch (err) {
            setMessage(err instanceof Error ? err.message : 'Erro ao salvar');
        } finally {
            setBusy(false);
        }
    }

    async function onAutoLink() {
        const id = itemId.trim();
        if (!id) return;
        setBusy(true);
        setMessage(null);
        try {
            const result = await autoLinkOpenFinanceItem(id);
            await reload();
            const n = result.linked?.length ?? 0;
            if (n > 0) {
                setItemId('');
                setPluggyPreview(null);
                setManualOpen(false);
                setMessage(null);
            } else {
                setMessage('Escolha a carteira em Opções.');
                setManualOpen(true);
                try {
                    setPluggyPreview(await fetchPluggyItemAccountsPreview(id));
                } catch {
                    setPluggyPreview(null);
                }
            }
        } catch (err) {
            setMessage(err instanceof Error ? err.message : 'Erro ao vincular');
        } finally {
            setBusy(false);
        }
    }

    async function loadManualPreview() {
        const id = itemId.trim();
        if (!id) return;
        setBusy(true);
        setMessage(null);
        try {
            setPluggyPreview(await fetchPluggyItemAccountsPreview(id));
        } catch (err) {
            setMessage(err instanceof Error ? err.message : 'Erro ao listar');
        } finally {
            setBusy(false);
        }
    }

    async function onUnlink(accountId: string) {
        setBusy(true);
        try {
            await unlinkOpenFinanceAccount(accountId);
            await reload();
        } catch (err) {
            setMessage(err instanceof Error ? err.message : 'Erro ao desvincular');
        } finally {
            setBusy(false);
        }
    }

    async function onRemoveCredentials() {
        if (!window.confirm('Remover credenciais Pluggy?')) return;
        setBusy(true);
        try {
            await removeOpenFinanceCredentials();
            setClientId('');
            setClientSecret('');
            setEditCreds(true);
            await reload();
        } finally {
            setBusy(false);
        }
    }

    const showSecretHint = Boolean(cred?.clientSecretMask && !clientSecret);

    return (
        <ProfileCard slot="half" title="Open Finance" subtitle={subtitle} icon="sync" ariaLabel="Open Finance Pluggy">
            {message ? <p className="profile-modern__feedback">{message}</p> : null}

            {(!credsOk || editCreds) && (
                <form className="profile-modern__field" onSubmit={(e) => void onSaveCredentials(e)}>
                    <span>Chaves Pluggy</span>
                    <input
                        className="profile-modern__input"
                        aria-label="Client ID"
                        value={clientId}
                        onChange={(e) => setClientId(e.target.value)}
                        placeholder="Client ID"
                        autoComplete="off"
                        spellCheck={false}
                    />
                    <input
                        type="password"
                        className="profile-modern__input"
                        aria-label="Client Secret"
                        value={clientSecret}
                        onChange={(e) => setClientSecret(e.target.value)}
                        placeholder={showSecretHint ? cred!.clientSecretMask! : 'Client Secret'}
                        autoComplete="new-password"
                    />
                    <button type="submit" className="ui-form-btn ui-form-btn--contained" disabled={busy}>
                        Salvar
                    </button>
                </form>
            )}

            {credsOk && !editCreds ? (
                <label className="profile-modern__field">
                    <span>Vincular banco</span>
                    <div className="profile-modern__action-field">
                        <input
                            className="profile-modern__input"
                            value={itemId}
                            onChange={(e) => setItemId(e.target.value)}
                            placeholder="Item ID"
                            spellCheck={false}
                            autoComplete="off"
                            aria-label="Item ID Pluggy"
                        />
                        <button
                            type="button"
                            className="ui-form-btn ui-form-btn--contained"
                            disabled={busy || !itemId.trim()}
                            onClick={() => void onAutoLink()}
                        >
                            Vincular
                        </button>
                    </div>
                </label>
            ) : null}

            {linked.length > 0 ? (
                <ul className="profile-open-finance__chips" aria-label="Contas vinculadas">
                    {linked.map((a) => (
                        <li key={a.id} className="profile-open-finance__chip">
                            <span>{a.name}</span>
                            <button
                                type="button"
                                className="profile-open-finance__chip-x"
                                aria-label={`Desvincular ${a.name}`}
                                disabled={busy}
                                onClick={() => void onUnlink(a.id)}
                            >
                                <MaterialIcon name="close" variant="app" opticalSize={16} />
                            </button>
                        </li>
                    ))}
                </ul>
            ) : null}

            {credsOk ? (
                <details
                    className="profile-open-finance__more"
                    open={manualOpen}
                    onToggle={(e) => {
                        const open = (e.target as HTMLDetailsElement).open;
                        setManualOpen(open);
                        if (open && !pluggyPreview && itemId.trim()) void loadManualPreview();
                    }}
                >
                    <summary>Opções</summary>
                    <ManualPluggyLinkPanel
                        itemId={itemId}
                        busy={busy}
                        pluggyPreview={pluggyPreview}
                        linkable={accounts.filter((a) => !a.linked)}
                        onLoad={() => void loadManualPreview()}
                        onLink={async (localId, pluggyAccountId) => {
                            const pluggyItemId = itemId.trim();
                            if (!pluggyItemId || !pluggyAccountId) return;
                            setBusy(true);
                            try {
                                await linkOpenFinanceAccount(localId, pluggyItemId, pluggyAccountId);
                                await reload();
                                setMessage(null);
                                setPluggyPreview(await fetchPluggyItemAccountsPreview(pluggyItemId));
                            } catch (err) {
                                setMessage(err instanceof Error ? err.message : 'Erro ao vincular');
                            } finally {
                                setBusy(false);
                            }
                        }}
                    />
                    <div className="profile-modern__card-foot">
                        <button
                            type="button"
                            className="profile-modern__text-btn"
                            disabled={busy}
                            onClick={() => setEditCreds(true)}
                        >
                            Chaves Pluggy
                        </button>
                        <button
                            type="button"
                            className="profile-modern__text-btn profile-modern__text-btn--danger"
                            disabled={busy}
                            onClick={() => void onRemoveCredentials()}
                        >
                            Remover chaves
                        </button>
                    </div>
                </details>
            ) : null}
        </ProfileCard>
    );
}

function ManualPluggyLinkPanel({
    itemId,
    busy,
    pluggyPreview,
    linkable,
    onLoad,
    onLink
}: {
    itemId: string;
    busy: boolean;
    pluggyPreview: PluggyItemAccountsPreview | null;
    linkable: OpenFinanceSettings['linkableAccounts'];
    onLoad: () => void;
    onLink: (localAccountId: string, pluggyAccountId: string) => void;
}) {
    const [picked, setPicked] = useState<Record<string, string>>({});

    if (!itemId.trim()) {
        return <p className="profile-agent-tokens__compact">Informe o Item ID acima.</p>;
    }

    return (
        <div className="profile-open-finance__manual">
            {!pluggyPreview?.pluggyAccounts?.length ? (
                <button
                    type="button"
                    className="profile-modern__text-btn"
                    disabled={busy}
                    onClick={() => void onLoad()}
                >
                    Carregar contas
                </button>
            ) : (
                <ul className="profile-open-finance__manual-list">
                    {pluggyPreview.pluggyAccounts.map((pa) => (
                        <li key={pa.id} className="profile-open-finance__manual-row">
                            <span className="profile-open-finance__manual-name">{pa.name}</span>
                            <select
                                className="profile-modern__input profile-modern__select"
                                aria-label={`Carteira para ${pa.name}`}
                                value={picked[pa.id] ?? ''}
                                onChange={(e) => setPicked((prev) => ({ ...prev, [pa.id]: e.target.value }))}
                            >
                                <option value="">Carteira…</option>
                                {linkable.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.name}
                                    </option>
                                ))}
                            </select>
                            <button
                                type="button"
                                className="ui-form-btn ui-form-btn--contained ui-form-btn--compact"
                                disabled={busy || !picked[pa.id]}
                                onClick={() => void onLink(picked[pa.id], pa.id)}
                            >
                                OK
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}