import type { ReactNode } from 'react';
import { MaterialIcon } from '../icons/MaterialIcon';

export type MovementStatusKind = 'gain' | 'expense';

type Props = {
    kind: MovementStatusKind;
    /** `false` = pendente / a receber */
    paid: boolean;
    children: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    /** Salvando status (rede) — mostra spinner no botão. */
    busy?: boolean;
    title?: string;
    ariaLabel?: string;
};

/** Badge de status alinhado ao legado (`expense-status-badge` em `dashboard.css`). */
export function MovementStatusBadge({
    kind,
    paid,
    children,
    onClick,
    disabled,
    busy = false,
    title,
    ariaLabel
}: Props) {
    const state = paid ? 'expense-status-badge--paid' : 'expense-status-badge--pending';
    const toggle = onClick ? (kind === 'gain' ? 'gain-received-toggle' : 'expense-paid-toggle') : '';
    const className = ['expense-status-badge', state, toggle, busy ? 'btn-busy expense-status-badge--loading' : '']
        .filter(Boolean)
        .join(' ');

    if (!onClick) {
        return <span className={className}>{children}</span>;
    }

    const defaultTitle = paid ? 'Clique para marcar como pendente' : 'Clique para marcar como pago';

    return (
        <button
            type="button"
            className={className}
            onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onClick();
            }}
            disabled={disabled || busy}
            title={busy ? 'Salvando…' : title ?? defaultTitle}
            aria-label={busy ? 'Salvando status' : ariaLabel ?? title ?? defaultTitle}
            aria-pressed={paid}
            aria-busy={busy || undefined}
        >
            {busy ? (
                <MaterialIcon
                    name="progress_activity"
                    variant="app"
                    opticalSize={18}
                    className="expense-status-badge__spinner"
                    aria-hidden
                />
            ) : (
                children
            )}
        </button>
    );
}