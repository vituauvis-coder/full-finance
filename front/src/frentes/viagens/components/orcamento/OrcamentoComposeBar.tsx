import { useState } from 'react';
import { formatBRL } from '../../utils/map-utils';

export type ComposeTone = 'paid' | 'topay' | 'free' | 'used' | 'saved' | 'still';

export type ComposeSegment = {
    id: string;
    label: string;
    value: number;
    pct: number;
    tone: ComposeTone;
};

type Props = {
    segments: ComposeSegment[];
    ariaLabel: string;
    progressPct?: number;
};

export function OrcamentoComposeBar({ segments, ariaLabel, progressPct }: Props) {
    const [active, setActive] = useState<string | null>(null);

    function activate(id: string) {
        setActive(id);
    }

    function clearIfIdle() {
        setActive(null);
    }

    return (
        <div
            className={`orc-compose${active ? ' is-active' : ''}`}
            onMouseLeave={clearIfIdle}
        >
            <div className={`orc-segbar-row${progressPct != null ? ' orc-segbar-row--progress' : ''}`}>
                <div className="orc-segbar orc-segbar--interactive" role="group" aria-label={ariaLabel}>
                    {segments.map((segment) => (
                        <button
                            key={segment.id}
                            type="button"
                            className={`orc-segbar__seg orc-segbar__${segment.tone}${active === segment.id ? ' is-active' : ''}`}
                            style={{ width: `${segment.pct}%` }}
                            aria-label={`${segment.label}: ${formatBRL(segment.value)}`}
                            aria-pressed={active === segment.id}
                            onMouseEnter={() => activate(segment.id)}
                            onFocus={() => activate(segment.id)}
                            onBlur={clearIfIdle}
                            onClick={() => activate(segment.id)}
                        />
                    ))}
                </div>
                {progressPct != null ? (
                    <strong className="orc-segbar__pct" aria-label={`Progresso ${progressPct}%`}>
                        {progressPct}%
                    </strong>
                ) : null}
            </div>
            <ul className="orc-legend">
                {segments.map((segment) => (
                    <li key={segment.id}>
                        <button
                            type="button"
                            className={`orc-legend__item orc-legend__item--${segment.tone}${active === segment.id ? ' is-active' : ''}`}
                            aria-pressed={active === segment.id}
                            onMouseEnter={() => activate(segment.id)}
                            onFocus={() => activate(segment.id)}
                            onBlur={clearIfIdle}
                            onClick={() => activate(segment.id)}
                        >
                            <span className="orc-legend__swatch" aria-hidden="true" />
                            <span className="orc-legend__label">{segment.label}</span>
                            <strong className="orc-legend__value">{formatBRL(segment.value)}</strong>
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}
