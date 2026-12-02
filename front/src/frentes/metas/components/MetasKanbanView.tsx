import { META_STATUSES, META_STATUS_KEYS } from '../domain/metaStatuses';
import { normalizeMetaGoal } from '../domain/metasDashboard';
import { metaCategoryMeta } from '../domain/metaCategories';
import type { LifeGoal } from '../types';

type Props = {
    goals: LifeGoal[];
    onOpen: (id: string) => void;
};

export function MetasKanbanView({ goals, onOpen }: Props) {
    const columns = META_STATUS_KEYS.map((status) => ({
        status,
        label: META_STATUSES[status].label,
        items: goals.filter((g) => normalizeMetaGoal(g).status === status)
    }));

    return (
        <div className="metas-kanban" role="list" aria-label="Kanban por status">
            {columns.map((col) => (
                <article key={col.status} className="metas-kanban__col" role="listitem">
                    <header className="metas-kanban__head">
                        <h3>{col.label}</h3>
                        <span>{col.items.length}</span>
                    </header>
                    <ul className="metas-kanban__cards">
                        {col.items.map((goal) => {
                            const n = normalizeMetaGoal(goal);
                            const cat = metaCategoryMeta(n.lifeCategory);
                            return (
                                <li key={goal.id}>
                                    <button type="button" className="metas-kanban__card" onClick={() => onOpen(goal.id)}>
                                        <span>{goal.name}</span>
                                        <span className="metas-kanban__pill" style={{ color: cat.color }}>
                                            {cat.label}
                                        </span>
                                        <span className="metas-kanban__pct">{Math.round(n.progressPercent)}%</span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </article>
            ))}
        </div>
    );
}