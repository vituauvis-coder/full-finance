import { useMemo } from 'react';
import { metasAverageProgress, metasCategoryProgressBars, metasDonutSlices } from '../domain/metasDashboard';
import type { LifeGoal } from '../types';

type Props = {
    goals: LifeGoal[];
};

function conicFromSlices(slices: ReturnType<typeof metasDonutSlices>) {
    if (!slices.length) return 'conic-gradient(var(--metas-track) 0 100%)';
    let cursor = 0;
    const stops: string[] = [];
    for (const s of slices) {
        const next = cursor + s.fraction * 100;
        stops.push(`${s.color} ${cursor}% ${next}%`);
        cursor = next;
    }
    return `conic-gradient(${stops.join(', ')})`;
}

export function MetasInsightsRow({ goals }: Props) {
    const slices = useMemo(() => metasDonutSlices(goals), [goals]);
    const bars = useMemo(() => metasCategoryProgressBars(goals), [goals]);
    const average = useMemo(() => metasAverageProgress(goals), [goals]);
    const donutBg = useMemo(() => conicFromSlices(slices), [slices]);

    return (
        <div className="metas-insights">
            <article className="metas-panel metas-panel--donut" aria-label="Metas por categoria">
                <header className="metas-panel__head">
                    <h3>Metas por categoria</h3>
                </header>
                <div className="metas-donut-layout">
                    <div className="metas-donut" style={{ background: donutBg }} role="img" aria-label="Distribuição por categoria">
                        <span className="metas-donut__hole">
                            <strong>{Math.round(average)}%</strong>
                            <span>média</span>
                        </span>
                    </div>
                    <ul className="metas-donut-legend">
                        {slices.map((s) => (
                            <li key={s.key}>
                                <span className="metas-donut-legend__dot" style={{ background: s.color }} />
                                <span className="metas-donut-legend__label">{s.label}</span>
                                <span className="metas-donut-legend__count">{s.count}</span>
                            </li>
                        ))}
                        {!slices.length ? (
                            <li className="metas-donut-legend__empty">Sem metas neste ano</li>
                        ) : null}
                    </ul>
                </div>
            </article>

            <article className="metas-panel metas-panel--bars" aria-label="Progresso por categoria">
                <header className="metas-panel__head">
                    <h3>Progresso por categoria</h3>
                </header>
                <ul className="metas-cat-bars">
                    {bars.map((row) => (
                        <li key={row.key} className="metas-cat-bars__row">
                            <div className="metas-cat-bars__label">
                                <span className="metas-cat-bars__dot" style={{ background: row.color }} />
                                {row.label}
                            </div>
                            <div className="metas-cat-bars__track" role="progressbar" aria-valuenow={Math.round(row.percent)} aria-valuemin={0} aria-valuemax={100}>
                                <span
                                    className="metas-cat-bars__fill"
                                    style={{ width: `${Math.min(100, row.percent)}%`, background: row.color }}
                                />
                            </div>
                            <span className="metas-cat-bars__pct">{Math.round(row.percent)}%</span>
                        </li>
                    ))}
                    {!bars.length ? <li className="metas-cat-bars__empty">Nenhuma categoria com metas</li> : null}
                </ul>
            </article>
        </div>
    );
}