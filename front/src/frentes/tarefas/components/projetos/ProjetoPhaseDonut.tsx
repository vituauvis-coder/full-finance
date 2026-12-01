import { useId, useMemo, useState } from 'react';
import { PROJECT_BOARD_COLUMNS, PROJECT_BOARD_ORDER, projectBoardAccent } from '../../domain/projectBoard';
import type { ProjectBoardStatus } from '../../types';

type Props = {
    byPhase: Record<ProjectBoardStatus, number>;
    totalProjects: number;
};

export function ProjetoPhaseDonut({ byPhase, totalProjects }: Props) {
    const titleId = useId();
    const pipeline = PROJECT_BOARD_ORDER.filter((k) => k !== 'archived');
    const [active, setActive] = useState<ProjectBoardStatus | null>(null);

    const slices = useMemo(
        () =>
            pipeline.map((phase) => ({
                key: phase,
                label: PROJECT_BOARD_COLUMNS[phase].label,
                value: byPhase[phase] ?? 0,
                color: projectBoardAccent(phase)
            })),
        [byPhase, pipeline]
    );

    const sum = slices.reduce((acc, s) => acc + s.value, 0);
    const empty = sum <= 0;

    const r = 70;
    const stroke = 18;
    const c = 2 * Math.PI * r;
    const cx = 80;
    const cy = 80;
    const vb = 160;

    let offset = 0;
    const arcs = slices
        .filter((s) => s.value > 0)
        .map((s) => {
            const frac = sum > 0 ? s.value / sum : 0;
            const len = frac * c;
            const arc = {
                ...s,
                dash: `${len} ${Math.max(0, c - len)}`,
                offset: -offset,
                pct: sum > 0 ? Math.round((s.value / sum) * 100) : 0
            };
            offset += len;
            return arc;
        });

    const focus = active ? slices.find((s) => s.key === active) : null;
    const focusPct =
        focus && sum > 0 && focus.value > 0 ? Math.round((focus.value / sum) * 100) : 0;

    return (
        <div className="projetos-phase-donut" aria-label="Distribuição por fase">
            <header className="projetos-phase-donut__head">
                <span className="projetos-phase-donut__kicker">Status no quadro</span>
                <span className="projetos-phase-donut__sub">{totalProjects} projeto{totalProjects === 1 ? '' : 's'}</span>
            </header>
            <div className={`projetos-phase-donut__stage${empty ? ' is-empty' : ''}`}>
                <div className={`projetos-phase-donut__figure${empty ? ' is-empty' : ''}`}>
                    <svg className="projetos-phase-donut__svg" viewBox={`0 0 ${vb} ${vb}`} role="img" aria-labelledby={titleId}>
                        <title id={titleId}>Distribuição dos projetos por fase do kanban</title>
                        <circle
                            cx={cx}
                            cy={cy}
                            r={r}
                            className="projetos-phase-donut__track"
                            strokeWidth={stroke}
                            fill="none"
                        />
                        {!empty ? (
                            <g transform={`rotate(-90 ${cx} ${cy})`}>
                                {arcs.map((a) => {
                                    const dim = active != null && active !== a.key;
                                    const boost = active === a.key;
                                    return (
                                        <circle
                                            key={a.key}
                                            cx={cx}
                                            cy={cy}
                                            r={r}
                                            fill="none"
                                            stroke={a.color}
                                            strokeWidth={boost ? stroke + 5 : stroke}
                                            strokeLinecap="round"
                                            strokeDasharray={a.dash}
                                            strokeDashoffset={a.offset}
                                            className={`projetos-phase-donut__slice${dim ? ' is-dim' : ''}${boost ? ' is-active' : ''}`}
                                            onMouseEnter={() => setActive(a.key)}
                                            onMouseLeave={() => setActive(null)}
                                            onFocus={() => setActive(a.key)}
                                            onBlur={() => setActive(null)}
                                            style={{ pointerEvents: 'stroke' }}
                                            tabIndex={0}
                                            role="graphics-symbol"
                                            aria-label={`${a.label}: ${a.value} (${a.pct}%)`}
                                        />
                                    );
                                })}
                            </g>
                        ) : null}
                    </svg>
                    <div className="projetos-phase-donut__center" aria-live="polite">
                        {focus && !empty ? (
                            <>
                                <span className="projetos-phase-donut__center-value">{focus.value}</span>
                                <span className="projetos-phase-donut__center-label">{focus.label}</span>
                                <span className="projetos-phase-donut__center-hint">{focusPct}%</span>
                            </>
                        ) : (
                            <>
                                <span className="projetos-phase-donut__center-value">{totalProjects}</span>
                                <span className="projetos-phase-donut__center-label">
                                    {empty ? 'Nenhum' : 'Ativos'}
                                </span>
                            </>
                        )}
                    </div>
                </div>
                <ul className="projetos-phase-donut__legend">
                    {slices.map((s) => {
                        const pct = sum > 0 && s.value > 0 ? Math.round((s.value / sum) * 100) : 0;
                        const isActive = active === s.key;
                        return (
                            <li key={s.key}>
                                <button
                                    type="button"
                                    className={`projetos-phase-donut__chip${isActive ? ' is-active' : ''}${s.value === 0 ? ' is-zero' : ''}`}
                                    onMouseEnter={() => setActive(s.key)}
                                    onMouseLeave={() => setActive(null)}
                                    onFocus={() => setActive(s.key)}
                                    onBlur={() => setActive(null)}
                                >
                                    <span className="projetos-phase-donut__chip-dot" style={{ background: s.color }} />
                                    <span className="projetos-phase-donut__chip-label">{s.label}</span>
                                    <span className="projetos-phase-donut__chip-meta">
                                        <strong>{s.value}</strong>
                                        {s.value > 0 ? <span>{pct}%</span> : null}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </div>
    );
}