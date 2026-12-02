import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { metasByQuadrant } from '../domain/metasDashboard';
import { META_QUADRANTS, META_QUADRANT_KEYS, metaQuadrantMeta } from '../domain/metaQuadrants';
import type { MetaCategoryFilter } from '../hooks/useMetasWorkspace';
import type { LifeGoal } from '../types';
import { MetasMatrixGoalItem } from './MetasMatrixGoalItem';

type Props = {
    goals: LifeGoal[];
    categoryFilter: MetaCategoryFilter;
    onOpenGoal: (id: string) => void;
};

export function MetasMatrixView({ goals, categoryFilter, onOpenGoal }: Props) {
    const buckets = metasByQuadrant(goals, categoryFilter);

    return (
        <section className="metas-matrix" aria-label="Matriz de prioridades">
            {META_QUADRANT_KEYS.map((key) => {
                const meta = metaQuadrantMeta(key);
                const items = buckets[key] ?? [];
                return (
                    <article
                        key={key}
                        className={`metas-matrix__quadrant metas-matrix__quadrant--${META_QUADRANTS[key].tone}`}
                    >
                        <header className="metas-matrix__head">
                            <MaterialIcon name={meta.icon} variant="app" opticalSize={18} />
                            <h3>{meta.label}</h3>
                            <span className="metas-matrix__count">{items.length}</span>
                        </header>
                        <ul className="metas-matrix__list">
                            {items.map((g) => (
                                <li key={g.id}>
                                    <MetasMatrixGoalItem goal={g as LifeGoal} onOpen={onOpenGoal} />
                                </li>
                            ))}
                            {!items.length ? <li className="metas-matrix__empty">Nenhuma meta aqui</li> : null}
                        </ul>
                    </article>
                );
            })}
        </section>
    );
}