import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { META_CATEGORIES, META_CATEGORY_KEYS } from '../domain/metaCategories';
import type { MetaCategoryFilter } from '../hooks/useMetasWorkspace';
import type { MetaViewMode } from '../types';

type Props = {
    categoryFilter: MetaCategoryFilter;
    categoryCounts: Record<string, number>;
    totalInYear: number;
    viewMode: MetaViewMode;
    onCategoryChange: (filter: MetaCategoryFilter) => void;
    onViewChange: (mode: MetaViewMode) => void;
};

export function MetasToolbar({
    categoryFilter,
    categoryCounts,
    totalInYear,
    viewMode,
    onCategoryChange,
    onViewChange
}: Props) {
    return (
        <div className="metas-toolbar">
            <div className="metas-toolbar__filters" role="toolbar" aria-label="Filtrar por categoria">
                <button
                    type="button"
                    className={`metas-chip metas-chip--all${categoryFilter === 'todas' ? ' is-active' : ''}`}
                    onClick={() => onCategoryChange('todas')}
                >
                    Todas
                    <span className="metas-chip__count">{totalInYear}</span>
                </button>
                {META_CATEGORY_KEYS.map((key) => {
                    const meta = META_CATEGORIES[key];
                    const count = categoryCounts[key] ?? 0;
                    if (!count && categoryFilter !== key) return null;
                    return (
                        <button
                            key={key}
                            type="button"
                            className={`metas-chip${categoryFilter === key ? ' is-active' : ''}`}
                            style={{ '--metas-chip-accent': meta.color } as React.CSSProperties}
                            onClick={() => onCategoryChange(key as MetaCategoryFilter)}
                        >
                            {meta.label}
                            <span className="metas-chip__count">{count}</span>
                        </button>
                    );
                })}
            </div>
            <div className="metas-toolbar__views" role="tablist" aria-label="Modo de visualização">
                {(
                    [
                        { id: 'lista', label: 'Lista', icon: 'format_list_bulleted' },
                        { id: 'kanban', label: 'Kanban', icon: 'view_kanban' },
                        { id: 'matriz', label: 'Matriz', icon: 'grid_view' }
                    ] as const
                ).map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={viewMode === tab.id}
                        className={`metas-view-tab${viewMode === tab.id ? ' is-active' : ''}`}
                        onClick={() => onViewChange(tab.id)}
                    >
                        <MaterialIcon name={tab.icon} variant="app" opticalSize={18} />
                        {tab.label}
                    </button>
                ))}
            </div>
        </div>
    );
}