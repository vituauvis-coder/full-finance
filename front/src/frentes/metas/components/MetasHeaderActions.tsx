import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { useMetasHeaderWorkspace, useMetasRequestNewGoal } from '../context/MetasHeaderSlotContext';

export function MetasHeaderActions({ hidden }: { hidden: boolean }) {
    const onNew = useMetasRequestNewGoal();
    const workspace = useMetasHeaderWorkspace();

    if (hidden) return null;

    return (
        <div
            id="metas-header-actions"
            className="page-toolbar header-page-actions metas-header-actions"
            aria-label="Ações de metas"
        >
            {workspace ? (
                <>
                    <label className="metas-header-actions__year">
                        <span className="skeleton-visually-hidden">Ano</span>
                        <select
                            value={workspace.year}
                            onChange={(e) => workspace.setYear(parseInt(e.target.value, 10))}
                            aria-label="Ano das metas"
                        >
                            {workspace.yearOptions.map((y) => (
                                <option key={y} value={y}>
                                    {y}
                                </option>
                            ))}
                        </select>
                    </label>
                    <button
                        type="button"
                        className="metas-header-actions__icon-btn"
                        title="Atualizar"
                        aria-label="Atualizar metas"
                        onClick={() => workspace.onRefresh()}
                    >
                        <MaterialIcon name="refresh" variant="app" opticalSize={20} />
                    </button>
                </>
            ) : null}
            <button type="button" className="btn-primary header-action-btn metas-header-actions__add" onClick={() => onNew()}>
                <MaterialIcon name="add" variant="app" opticalSize={20} />
            </button>
        </div>
    );
}