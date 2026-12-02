import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { metaCategoryMeta } from '../domain/metaCategories';
import { normalizeMetaGoal } from '../domain/metasDashboard';
import { metaQuadrantMeta } from '../domain/metaQuadrants';
import type { LifeGoal } from '../types';

type Props = {
    goal: LifeGoal;
    onOpen: (id: string) => void;
};

export function MetasMatrixGoalItem({ goal, onOpen }: Props) {
    const n = normalizeMetaGoal(goal);
    const cat = metaCategoryMeta(n.lifeCategory);
    const quad = metaQuadrantMeta(n.quadrant);

    return (
        <button type="button" className="metas-matrix-item" onClick={() => onOpen(goal.id)}>
            <div className="metas-matrix-item__top">
                <span className="metas-matrix-item__title">{goal.name}</span>
                <MaterialIcon name={quad.icon} variant="app" opticalSize={16} className="metas-matrix-item__quad-icon" />
            </div>
            <span className="metas-matrix-item__pill" style={{ '--pill-color': cat.color } as React.CSSProperties}>
                {cat.label}
            </span>
            <span
                className="metas-matrix-item__progress"
                role="progressbar"
                aria-valuenow={Math.round(n.progressPercent)}
                aria-valuemin={0}
                aria-valuemax={100}
            >
                <span
                    className="metas-matrix-item__progress-fill"
                    style={{ width: `${n.progressPercent}%`, background: cat.color }}
                />
            </span>
        </button>
    );
}