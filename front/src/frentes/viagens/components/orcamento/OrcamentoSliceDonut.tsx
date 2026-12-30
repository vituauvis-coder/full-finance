import { useId, useState } from 'react';
import { formatBRL } from '../../utils/map-utils';

export type DonutSlice = {
    key: string;
    label: string;
    value: number;
    color: string;
};

type Props = {
    variant: 'budget' | 'goal';
    ariaLabel: string;
    title: string;
    total: number;
    idleLabel: string;
    idleValue: string;
    idleHint?: string;
    slices: DonutSlice[];
};

export function OrcamentoSliceDonut({
    variant,
    ariaLabel,
    title,
    total,
    idleLabel,
    idleValue,
    idleHint,
    slices
}: Props) {
    const listId = useId();
    const [active, setActive] = useState<string | null>(null);

    const r = 70;
    const stroke = 20;
    const c = 2 * Math.PI * r;
    const cx = 80;
    const cy = 80;
    const vb = 160;
    const sum = slices.reduce((acc, slice) => acc + Math.max(0, slice.value), 0);
    const empty = total <= 0 || sum <= 0;

    let offset = 0;
    const arcs = slices.map((slice) => {
        const value = Math.max(0, slice.value);
        const frac = sum > 0 ? value / sum : 0;
        const len = frac * c;
        const arc = {
            ...slice,
            value,
            dash: `${len} ${Math.max(0, c - len)}`,
            offset: -offset,
            pct: total > 0 ? Math.round((value / total) * 100) : 0
        };
        offset += len;
        return arc;
    });

    const focus = active ? arcs.find((arc) => arc.key === active) : null;

    return (
        <div className={`orc-donut orc-donut--${variant}`} aria-label={ariaLabel}>
            <div className={`orc-donut__stage${empty ? ' is-empty' : ''}`}>
                <div className={`orc-donut__figure${empty ? ' is-empty' : ''}`}>
                    <svg className="orc-donut__svg" viewBox={`0 0 ${vb} ${vb}`} role="img" aria-labelledby={listId}>
                        <title id={listId}>{title}</title>
                        <circle cx={cx} cy={cy} r={r} className="orc-donut__track" strokeWidth={stroke} fill="none" />
                        {!empty ? (
                            <g transform={`rotate(-90 ${cx} ${cy})`}>
                                {arcs.map((arc) => {
                                    if (arc.value <= 0) return null;
                                    const dim = active != null && active !== arc.key;
                                    const boost = active === arc.key;
                                    return (
                                        <circle
                                            key={arc.key}
                                            cx={cx}
                                            cy={cy}
                                            r={r}
                                            fill="none"
                                            stroke={arc.color}
                                            strokeWidth={boost ? stroke + 4 : stroke}
                                            strokeLinecap="round"
                                            strokeDasharray={arc.dash}
                                            strokeDashoffset={arc.offset}
                                            className={`orc-donut__slice orc-donut__slice--${arc.key}${dim ? ' is-dim' : ''}${boost ? ' is-active' : ''}`}
                                            onMouseEnter={() => setActive(arc.key)}
                                            onMouseLeave={() => setActive(null)}
                                            onFocus={() => setActive(arc.key)}
                                            onBlur={() => setActive(null)}
                                            style={{ pointerEvents: 'stroke' }}
                                            tabIndex={0}
                                            role="graphics-symbol"
                                            aria-label={`${arc.label} ${formatBRL(arc.value)}`}
                                        />
                                    );
                                })}
                            </g>
                        ) : null}
                    </svg>
                    <div className="orc-donut__center">
                        {focus ? (
                            <>
                                <span className={`orc-donut__center-tag orc-donut__center-tag--${focus.key}`}>
                                    {focus.label}
                                </span>
                                <strong className="orc-donut__center-val">{formatBRL(focus.value)}</strong>
                                <span className="orc-donut__center-pct">{focus.pct}%</span>
                            </>
                        ) : (
                            <>
                                <span className="orc-donut__center-label">{idleLabel}</span>
                                <strong className="orc-donut__center-val">{idleValue}</strong>
                                {idleHint ? <span className="orc-donut__center-pct">{idleHint}</span> : null}
                            </>
                        )}
                    </div>
                </div>

                <div className="orc-donut__legend" role="tablist" aria-label={`Legenda de ${title}`}>
                    {arcs.map((arc) => {
                        const isOn = active === arc.key;
                        return (
                            <button
                                key={arc.key}
                                type="button"
                                role="tab"
                                aria-selected={isOn}
                                className={`orc-donut__chip orc-donut__chip--${arc.key}${isOn ? ' is-active' : ''}${arc.value <= 0 ? ' is-zero' : ''}`}
                                onMouseEnter={() => setActive(arc.key)}
                                onMouseLeave={() => setActive(null)}
                                onFocus={() => setActive(arc.key)}
                                onBlur={() => setActive(null)}
                                onClick={() => setActive(isOn ? null : arc.key)}
                            >
                                <span className="orc-donut__chip-dot" aria-hidden />
                                <span className="orc-donut__chip-name">{arc.label}</span>
                                <strong className="orc-donut__chip-val">{formatBRL(arc.value)}</strong>
                                <span className="orc-donut__chip-pct">{arc.pct}%</span>
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
