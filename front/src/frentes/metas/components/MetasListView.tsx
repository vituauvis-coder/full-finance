import { normalizeMetaGoal } from '../domain/metasDashboard';
import { metaCategoryMeta } from '../domain/metaCategories';
import { metaQuadrantMeta } from '../domain/metaQuadrants';
import type { LifeGoal } from '../types';

type Props = {
    goals: LifeGoal[];
    onOpen: (id: string) => void;
};

export function MetasListView({ goals, onOpen }: Props) {
    if (!goals.length) {
        return <p className="metas-list__empty">Nenhuma meta neste filtro.</p>;
    }

    return (
        <ul className="metas-list" role="list">
            {goals.map((goal) => {
                const n = normalizeMetaGoal(goal);
                const cat = metaCategoryMeta(n.lifeCategory);
                const quad = metaQuadrantMeta(n.quadrant);
                return (
                    <li key={goal.id}>
                        <button type="button" className="metas-list__row" onClick={() => onOpen(goal.id)}>
                            <span className="metas-list__name">{goal.name}</span>
                            <span className="metas-list__pill" style={{ color: cat.color }}>
                                {cat.label}
                            </span>
                            <span className="metas-list__quad">{quad.label}</span>
                            <span className="metas-list__pct">{Math.round(n.progressPercent)}%</span>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}