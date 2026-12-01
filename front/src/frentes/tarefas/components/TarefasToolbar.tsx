import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import type { TarefaViewMode } from '../types';

type Props = {
    viewMode: TarefaViewMode;
    onViewChange: (mode: TarefaViewMode) => void;
    onManageAreas?: () => void;
};

export function TarefasToolbar({ viewMode, onViewChange, onManageAreas }: Props) {
    return (
        <div className="tarefas-toolbar tarefas-toolbar--minimal">
            <div className="tarefas-toolbar__row">
                {onManageAreas ? (
                    <button
                        type="button"
                        className="tarefas-toolbar__areas-btn"
                        onClick={onManageAreas}
                        title="Gerenciar áreas"
                    >
                        <MaterialIcon name="tune" variant="app" opticalSize={16} />
                        Áreas
                    </button>
                ) : (
                    <span />
                )}
                <div className="tarefas-toolbar__views" role="tablist" aria-label="Modo de visualização">
                    {(
                        [
                            { id: 'lista', label: 'Lista', icon: 'format_list_bulleted' },
                            { id: 'board', label: 'Quadro', icon: 'view_kanban' }
                        ] as const
                    ).map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={viewMode === tab.id}
                            className={`tarefas-view-tab${viewMode === tab.id ? ' is-active' : ''}`}
                            onClick={() => onViewChange(tab.id)}
                        >
                            <MaterialIcon name={tab.icon} variant="app" opticalSize={18} />
                            <span className="skeleton-visually-hidden">{tab.label}</span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}