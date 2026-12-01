import { useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { AgendaTaskSlot } from '../../domain/tarefasAgenda';
import {
    formatPlannerMinutesBrief,
    plannerDayCategoryTimeSlices,
    type PlannerDayCategorySlice
} from '../../domain/plannerAgenda';
import type { LifeTaskCategory } from '../../types';

type Props = {
    slots: AgendaTaskSlot[];
    categories: LifeTaskCategory[];
};

const SIZE = 134;
const CX = SIZE / 2;
const CY = SIZE / 2;
const RING_R = 47;
const STROKE = 14;
const CIRC = 2 * Math.PI * RING_R;
/** Folga mínima entre fatias (px no perímetro). */
const SEG_GAP = 1.25;
/** Tolerância radial para hover (unidades do viewBox). */
const HIT_PAD = 6;

type SegmentGeom = { slice: PlannerDayCategorySlice; len: number; offset: number };

function ariaSummary(slices: PlannerDayCategorySlice[], total: number): string {
    if (!total) return 'Nenhum tempo agendado por categoria neste dia.';
    const parts = slices.map((s) => `${s.label}: ${formatPlannerMinutesBrief(s.minutes)}`);
    return `Distribuição do dia: ${parts.join('; ')}. Total ${formatPlannerMinutesBrief(total)}.`;
}

export function PlannerDayCategoryDonut({ slots, categories }: Props) {
    const slices = useMemo(() => plannerDayCategoryTimeSlices(slots, categories), [slots, categories]);
    const total = useMemo(() => slices.reduce((sum, s) => sum + s.minutes, 0), [slices]);
    const [hovered, setHovered] = useState<PlannerDayCategorySlice | null>(null);
    const empty = total <= 0;

    const segments = useMemo((): SegmentGeom[] => {
        if (total <= 0 || !slices.length) return [];
        const gap = slices.length > 1 ? SEG_GAP * slices.length : 0;
        const usable = Math.max(CIRC - gap, 1);
        let offset = 0;
        return slices.map((slice) => {
            const raw = (slice.minutes / total) * usable;
            const len = Math.max(raw, 2);
            const seg = { slice, len, offset };
            offset += len + (slices.length > 1 ? SEG_GAP : 0);
            return seg;
        });
    }, [slices, total]);

    const pickSliceAt = (clientX: number, clientY: number, svg: SVGSVGElement) => {
        const pt = svg.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const ctm = svg.getScreenCTM();
        if (!ctm) return null;
        const local = pt.matrixTransform(ctm.inverse());
        const dx = local.x - CX;
        const dy = local.y - CY;
        const dist = Math.hypot(dx, dy);
        const inner = RING_R - STROKE / 2 - HIT_PAD;
        const outer = RING_R + STROKE / 2 + HIT_PAD;
        if (dist < inner || dist > outer) return null;

        let phi = Math.atan2(dy, dx) + Math.PI / 2;
        if (phi < 0) phi += Math.PI * 2;
        if (phi >= Math.PI * 2) phi -= Math.PI * 2;
        const arcPos = (phi / (Math.PI * 2)) * CIRC;

        for (const seg of segments) {
            if (arcPos >= seg.offset && arcPos <= seg.offset + seg.len) return seg.slice;
        }
        return null;
    };

    const handlePointer =
        (clear: boolean) => (e: ReactPointerEvent<SVGSVGElement>) => {
            if (clear || empty) {
                setHovered(null);
                return;
            }
            const slice = pickSliceAt(e.clientX, e.clientY, e.currentTarget);
            setHovered(slice);
        };

    const centerPrimary = hovered ? hovered.label : empty ? '—' : formatPlannerMinutesBrief(total);
    const centerSecondary =
        hovered && total > 0
            ? `${Math.round((hovered.minutes / total) * 100)}% · ${formatPlannerMinutesBrief(hovered.minutes)}`
            : empty
              ? 'Sem horários'
              : 'Total do dia';

    return (
        <div
            className={`tarefas-agenda-day-spread__donut${empty ? ' is-empty' : ''}${hovered ? ' is-hover' : ''}`}
            role="group"
            aria-label={ariaSummary(slices, total)}
        >
            <svg
                className="tarefas-agenda-day-spread__donut-svg"
                viewBox={`0 0 ${SIZE} ${SIZE}`}
                aria-hidden={empty}
                role={empty ? undefined : 'img'}
                onPointerMove={handlePointer(false)}
                onPointerLeave={handlePointer(true)}
                onPointerDown={handlePointer(false)}
            >
                <g transform={`rotate(-90 ${CX} ${CY})`}>
                    <circle
                        className="tarefas-agenda-day-spread__donut-track"
                        cx={CX}
                        cy={CY}
                        r={RING_R}
                        fill="none"
                        strokeWidth={STROKE}
                        pointerEvents="none"
                    />
                    {empty ? null : (
                        segments.map(({ slice, len, offset }) => {
                            const dim = hovered != null && hovered.key !== slice.key;
                            const active = hovered?.key === slice.key;
                            return (
                                <circle
                                    key={slice.key}
                                    className={`tarefas-agenda-day-spread__donut-seg${active ? ' is-active' : ''}`}
                                    cx={CX}
                                    cy={CY}
                                    r={RING_R}
                                    fill="none"
                                    stroke={slice.color}
                                    strokeWidth={STROKE}
                                    strokeDasharray={`${len} ${CIRC - len}`}
                                    strokeDashoffset={-offset}
                                    strokeLinecap="butt"
                                    opacity={dim ? 0.42 : 1}
                                    pointerEvents="none"
                                    aria-hidden
                                />
                            );
                        })
                    )}
                </g>
            </svg>
            <p className="tarefas-agenda-day-spread__donut-center" aria-live="polite">
                <span className="tarefas-agenda-day-spread__donut-center-main">{centerPrimary}</span>
                <span className="tarefas-agenda-day-spread__donut-center-sub">{centerSecondary}</span>
            </p>
        </div>
    );
}