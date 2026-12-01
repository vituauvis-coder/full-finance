import type { ReactNode } from 'react';
import { formatBRL } from '../../../lib/format';

type Props = {
    tone: 'gains' | 'expenses';
    currency: string;
    total: number;
    footLabel?: string;
    children: ReactNode;
    pagination?: ReactNode;
};

export function MovementsLedgerPanel({
    tone,
    currency,
    total,
    footLabel = 'Soma do período',
    children,
    pagination
}: Props) {
    return (
        <div className={`movements-ledger-panel movements-ledger-panel--${tone}`}>
            <div className="movements-ledger-panel__body">{children}</div>
            <div className="movements-ledger-panel__footer" role="row">
                <span className="movements-ledger-panel__foot-label">{footLabel}</span>
                <span className="movements-ledger-panel__foot-value">{formatBRL(total, currency)}</span>
            </div>
            {pagination ? <div className="movements-ledger-panel__pagination">{pagination}</div> : null}
        </div>
    );
}