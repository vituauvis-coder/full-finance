import { MaterialIcon } from '../../icons/MaterialIcon';
import { useMovementListFilters } from '../../../frentes/dinheiro/context/MovementListFiltersContext';

type Props = {
    hidden: boolean;
    id: string;
    ariaLabel: string;
    paidLabel: string;
    unpaidLabel: string;
    /** `gains` | `expenses` — cores dos chips ativos (legado). */
    tone: 'gains' | 'expenses';
    /** Recebido/Pendente — na página de entradas ficam na faixa abaixo do mapa. */
    showQuickStatus?: boolean;
};

function statusChipClass(active: boolean) {
    return `page-toolbar__chip quick-filter-btn header-quick-filter-btn header-quick-filter-btn--ghost${active ? ' active' : ''}`;
}

export function MovementFacetHeaderActions({
    hidden,
    id,
    ariaLabel,
    paidLabel,
    unpaidLabel,
    tone,
    showQuickStatus = true
}: Props) {
    const ctx = useMovementListFilters();
    if (hidden) return null;

    const status = tone === 'gains' ? ctx?.gainsStatus : ctx?.expensesStatus;
    const setPaid = tone === 'gains' ? ctx?.setGainsStatusPaid : ctx?.setExpensesStatusPaid;
    const setUnpaid = tone === 'gains' ? ctx?.setGainsStatusUnpaid : ctx?.setExpensesStatusUnpaid;

    return (
        <div
            id={id}
            className="page-toolbar header-page-actions"
            data-toolbar-accent={tone}
            aria-label={ariaLabel}
        >
            {showQuickStatus ? (
                <div className="page-toolbar__cluster" role="group" data-tone={tone}>
                    <button
                        type="button"
                        className={statusChipClass(!!status?.paid)}
                        data-quick-kind="status"
                        data-filter="paid"
                        aria-pressed={status?.paid ? 'true' : 'false'}
                        title={`Somente ${paidLabel.toLowerCase()} — pode combinar com ${unpaidLabel}`}
                        onClick={() => setPaid?.(!status?.paid)}
                    >
                        {paidLabel}
                    </button>
                    <button
                        type="button"
                        className={statusChipClass(!!status?.unpaid)}
                        data-quick-kind="status"
                        data-filter="unpaid"
                        aria-pressed={status?.unpaid ? 'true' : 'false'}
                        title={`Somente ${unpaidLabel.toLowerCase()} — pode combinar com ${paidLabel}`}
                        onClick={() => setUnpaid?.(!status?.unpaid)}
                    >
                        {unpaidLabel}
                    </button>
                </div>
            ) : null}
            <div className="page-toolbar__tools">
                {ctx?.headerSyncAction ? (
                    <button
                        type="button"
                        id={ctx.headerSyncAction.id}
                        className={`page-toolbar__icon btn-secondary header-action-btn header-action-btn--icon movements-header-btn--ghost${
                            tone === 'expenses' ? ' movements-header-btn--open-finance-sync' : ''
                        }`}
                        title={ctx.headerSyncAction.title}
                        aria-label={ctx.headerSyncAction.title}
                        disabled={ctx.headerSyncAction.busy}
                        onClick={ctx.headerSyncAction.onClick}
                    >
                        <MaterialIcon
                            name={ctx.headerSyncAction.busy ? 'progress_activity' : 'sync'}
                            variant="app"
                        />
                    </button>
                ) : null}
                {ctx?.headerIconAction ? (
                    <button
                        type="button"
                        id={ctx.headerIconAction.id}
                        className="page-toolbar__icon btn-secondary header-action-btn header-action-btn--icon page-toolbar__icon--badge-host movements-header-btn--ghost"
                        title={ctx.headerIconAction.title}
                        aria-label={ctx.headerIconAction.title}
                        onClick={ctx.headerIconAction.onClick}
                    >
                        <MaterialIcon name={ctx.headerIconAction.icon} variant="app" />
                        {ctx.headerIconAction.badge != null && ctx.headerIconAction.badge > 0 ? (
                            <span className="page-toolbar__icon-badge" aria-hidden="true">
                                {ctx.headerIconAction.badge > 9 ? '9+' : ctx.headerIconAction.badge}
                            </span>
                        ) : null}
                    </button>
                ) : null}
                {ctx?.headerAddAction ? (
                    <button
                        type="button"
                        id={ctx.headerAddAction.id}
                        className="page-toolbar__icon btn-primary header-action-btn header-action-btn--icon movements-header-btn--ghost"
                        title={tone === 'gains' ? 'Nova entrada' : 'Nova saída'}
                        aria-label={tone === 'gains' ? 'Nova entrada' : 'Nova saída'}
                        onClick={ctx.headerAddAction.onClick}
                    >
                        <MaterialIcon name="add" variant="app" />
                    </button>
                ) : null}
            </div>
        </div>
    );
}