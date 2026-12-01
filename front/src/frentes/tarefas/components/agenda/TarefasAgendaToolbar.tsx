import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { addDays, parseLocalDate, startOfWeekMonday, toDateKey } from '../../domain/tarefasAgenda';

const RANGE_FMT = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const DAY_FMT = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export type AgendaViewMode = 'planner' | 'week';

type Props = {
    view: AgendaViewMode;
    onViewChange: (view: AgendaViewMode) => void;
    weekStart: Date;
    dayFocus: Date;
    monthAnchor: Date;
    onWeekStartChange: (start: Date) => void;
    onDayFocusChange: (day: Date) => void;
    onMonthAnchorChange: (anchor: Date) => void;
    onToday: () => void;
    onOpenIntegrations: () => void;
};

export function TarefasAgendaToolbar({
    view,
    onViewChange,
    weekStart,
    dayFocus,
    monthAnchor,
    onWeekStartChange,
    onDayFocusChange,
    onMonthAnchorChange,
    onToday,
    onOpenIntegrations
}: Props) {
    const weekEnd = addDays(weekStart, 6);
    const weekLabel =
        weekStart.getMonth() === weekEnd.getMonth()
            ? RANGE_FMT.format(weekStart)
            : `${RANGE_FMT.format(weekStart)} – ${RANGE_FMT.format(weekEnd)}`;

    const title = view === 'planner' ? DAY_FMT.format(dayFocus) : weekLabel;

    const goPrev = () => {
        if (view === 'planner') {
            const next = addDays(dayFocus, -1);
            onDayFocusChange(next);
            if (next.getMonth() !== monthAnchor.getMonth() || next.getFullYear() !== monthAnchor.getFullYear()) {
                onMonthAnchorChange(next);
            }
            if (toDateKey(next) < toDateKey(weekStart) || toDateKey(next) > toDateKey(weekEnd)) {
                onWeekStartChange(startOfWeekMonday(next));
            }
        } else {
            onWeekStartChange(addDays(weekStart, -7));
        }
    };

    const goNext = () => {
        if (view === 'planner') {
            const next = addDays(dayFocus, 1);
            onDayFocusChange(next);
            if (next.getMonth() !== monthAnchor.getMonth() || next.getFullYear() !== monthAnchor.getFullYear()) {
                onMonthAnchorChange(next);
            }
            const end = addDays(weekStart, 6);
            if (toDateKey(next) < toDateKey(weekStart) || toDateKey(next) > toDateKey(end)) {
                onWeekStartChange(startOfWeekMonday(next));
            }
        } else {
            onWeekStartChange(addDays(weekStart, 7));
        }
    };

    const views: { id: AgendaViewMode; label: string; icon: string }[] = [
        { id: 'planner', label: 'Planner', icon: 'menu_book' },
        { id: 'week', label: 'Semana', icon: 'view_week' }
    ];

    return (
        <div className="tarefas-agenda-toolbar">
            <div className="tarefas-agenda-toolbar__nav">
                <button type="button" className="tarefas-agenda-toolbar__today" onClick={onToday}>
                    Hoje
                </button>
                <button type="button" className="tarefas-agenda-toolbar__arrow" aria-label="Anterior" onClick={goPrev}>
                    <MaterialIcon name="chevron_left" variant="app" opticalSize={22} />
                </button>
                <button type="button" className="tarefas-agenda-toolbar__arrow" aria-label="Próximo" onClick={goNext}>
                    <MaterialIcon name="chevron_right" variant="app" opticalSize={22} />
                </button>
                <h2 className="tarefas-agenda-toolbar__title">{title}</h2>
            </div>
            <div className="tarefas-agenda-toolbar__actions">
                <div className="tarefas-agenda-toolbar__views" role="group" aria-label="Visão da agenda">
                    {views.map((v) => (
                        <button
                            key={v.id}
                            type="button"
                            className={`tarefas-agenda-toolbar__view-opt${view === v.id ? ' is-active' : ''}`}
                            aria-pressed={view === v.id}
                            onClick={() => onViewChange(v.id)}
                        >
                            <MaterialIcon name={v.icon} variant="app" opticalSize={18} />
                            {v.label}
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    className="tarefas-agenda-toolbar__integrations"
                    aria-label="Integrações"
                    title="Integrações"
                    onClick={onOpenIntegrations}
                >
                    <MaterialIcon name="hub" variant="app" opticalSize={22} />
                </button>
            </div>
        </div>
    );
}

export function defaultWeekStart(): Date {
    return startOfWeekMonday(new Date());
}

export function syncAnchorsFromToday(): { weekStart: Date; dayFocus: Date; monthAnchor: Date } {
    const now = new Date();
    return {
        weekStart: startOfWeekMonday(now),
        dayFocus: now,
        monthAnchor: now
    };
}

export function anchorsFromDayKey(dayKey: string): { weekStart: Date; dayFocus: Date; monthAnchor: Date } {
    const d = parseLocalDate(dayKey);
    return {
        weekStart: startOfWeekMonday(d),
        dayFocus: d,
        monthAnchor: d
    };
}