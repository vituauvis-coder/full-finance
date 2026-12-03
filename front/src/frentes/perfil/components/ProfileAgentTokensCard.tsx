import { FormEvent, useCallback, useEffect, useState } from 'react';
import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import {
    createAgentToken,
    listAgentTokens,
    revokeAgentToken,
    type AgentTokenMeta
} from '../api/agentTokens';
import { ProfileCard } from './ProfileCard';

export function ProfileAgentTokensCard() {
    const [tokens, setTokens] = useState<AgentTokenMeta[]>([]);
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [plainToken, setPlainToken] = useState<string | null>(null);

    const apiBase =
        typeof window !== 'undefined' ? `${window.location.origin}/api` : 'https://seu-mundo.com/api';

    const reload = useCallback(async () => {
        try {
            const rows = await listAgentTokens();
            setTokens(rows);
        } catch (e) {
            setMessage(e instanceof Error ? e.message : 'Erro ao carregar');
        }
    }, []);

    useEffect(() => {
        void reload();
    }, [reload]);

    async function onCreate(e: FormEvent) {
        e.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) return;
        setBusy(true);
        setMessage(null);
        setPlainToken(null);
        try {
            const res = await createAgentToken(trimmed);
            setPlainToken(res.token);
            setName('');
            await reload();
        } catch (err) {
            setMessage(err instanceof Error ? err.message : 'Erro ao criar');
        } finally {
            setBusy(false);
        }
    }

    async function onRevoke(id: string) {
        if (!window.confirm('Revogar este token?')) return;
        setBusy(true);
        setMessage(null);
        try {
            await revokeAgentToken(id);
            await reload();
        } catch (err) {
            setMessage(err instanceof Error ? err.message : 'Erro ao revogar');
        } finally {
            setBusy(false);
        }
    }

    return (
        <ProfileCard
            slot="half"
            title="Bots"
            subtitle="Grok e automações"
            icon="smart_toy"
            iconAccent
            ariaLabel="Token de API para bots"
        >
            <form className="profile-modern__field" onSubmit={(e) => void onCreate(e)}>
                <span>Novo token</span>
                <div className="profile-modern__action-field">
                    <input
                        className="profile-modern__input"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        disabled={busy}
                        placeholder="Apelido"
                        autoComplete="off"
                        maxLength={80}
                    />
                    <button
                        type="submit"
                        className="ui-form-btn ui-form-btn--contained"
                        disabled={busy || !name.trim()}
                    >
                        Gerar
                    </button>
                </div>
            </form>

            {plainToken ? (
                <code className="profile-agent-tokens__secret" role="status">
                    {plainToken}
                </code>
            ) : null}
            {message ? <p className="profile-modern__feedback">{message}</p> : null}

            {tokens.length > 0 ? (
                <ul className="profile-open-finance__chips" aria-label="Tokens ativos">
                    {tokens.map((t) => (
                        <li key={t.id} className="profile-open-finance__chip">
                            <span>{t.name}</span>
                            <button
                                type="button"
                                className="profile-open-finance__chip-x"
                                aria-label={`Revogar ${t.name}`}
                                disabled={busy}
                                onClick={() => void onRevoke(t.id)}
                            >
                                <MaterialIcon name="close" variant="app" opticalSize={16} />
                            </button>
                        </li>
                    ))}
                </ul>
            ) : null}

            <details className="profile-open-finance__more">
                <summary>API</summary>
                <p className="profile-agent-tokens__compact">
                    <code>Authorization: Bearer mm_agent_…</code> · <code>{apiBase}</code>
                </p>
            </details>
        </ProfileCard>
    );
}