import { useCallback, useEffect, useRef, useState } from 'react';
import { MaterialIcon } from '../icons/MaterialIcon';
import { useCanonicalNotificationsBandeja } from '../../hooks/useCanonicalNotificationsBandeja';

export function HeaderNotifications() {
    const { loading, error, bellCount, rows, retry, markAllRead } = useCanonicalNotificationsBandeja();
    const [open, setOpen] = useState(false);
    const panelRef = useRef<HTMLDivElement>(null);

    const close = useCallback(() => setOpen(false), []);

    useEffect(() => {
        if (!open) return;
        const onDoc = (e: MouseEvent) => {
            if (panelRef.current && !panelRef.current.contains(e.target as Node)) close();
        };
        document.addEventListener('mousedown', onDoc);
        return () => document.removeEventListener('mousedown', onDoc);
    }, [open, close]);

    const showBadge = !loading && !error && bellCount > 0;

    return (
        <div className="header-notifications" ref={panelRef}>
            <button
                type="button"
                className="header-btn"
                id="notifications-btn"
                title="Avisos"
                aria-expanded={open}
                aria-haspopup="true"
                aria-controls="notifications-panel"
                onClick={() => setOpen((v) => !v)}
            >
                <MaterialIcon name="notifications" variant="app" />
                <span
                    className={`notification-badge${showBadge ? '' : ' hidden'}`}
                    aria-label="Quantidade de avisos"
                >
                    {bellCount}
                </span>
            </button>
            <div
                id="notifications-panel"
                className={`notifications-panel${open ? '' : ' hidden'}`}
                role="menu"
                aria-label="Avisos"
            >
                <div className="notifications-panel-head">
                    <span className="notifications-panel-title">Avisos</span>
                    <span className="notifications-panel-hint">Contrato canônico · Finanças</span>
                    {showBadge ? (
                        <button type="button" className="btn-secondary btn-small" onClick={() => void markAllRead()}>
                            Marcar lidos
                        </button>
                    ) : null}
                </div>
                {loading ? (
                    <p className="notifications-empty" role="status">
                        Carregando avisos…
                    </p>
                ) : error ? (
                    <div className="notifications-empty" role="alert">
                        <p>{error}</p>
                        <button type="button" className="btn-secondary btn-small" onClick={() => void retry()}>
                            Tentar novamente
                        </button>
                    </div>
                ) : (
                    <ul id="notifications-list" className="notifications-list" role="none">
                        {rows.length === 0 ? (
                            <li className="notifications-empty" role="status">
                                Nenhum aviso no momento.
                            </li>
                        ) : (
                            rows.slice(0, 30).map((n) => (
                                <li key={n.id} className={`notifications-item${n.read ? ' is-read' : ''}`}>
                                    <strong>{n.title || n.kind || 'Aviso'}</strong>
                                    <p className="card-metric-hint">{n.body}</p>
                                </li>
                            ))
                        )}
                    </ul>
                )}
            </div>
        </div>
    );
}