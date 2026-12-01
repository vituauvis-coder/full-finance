import type { CSSProperties } from 'react';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import type { AgendaProjectSpan } from '../../domain/agendaProjects';
import { plannerTopThree } from '../../domain/plannerAgenda';
import { taskCategoryColor } from '../../domain/tarefasHome';
import { AGENDA_HOUR_START, toDateKey, type AgendaTaskSlot } from '../../domain/tarefasAgenda';
import { formatTaskPeriodOnCard } from '../../domain/taskScheduleDates';
import type { LifeProject, LifeTask, LifeTaskCategory } from '../../types';
import { usePlannerDayNotes } from '../../hooks/usePlannerDayNotes';
import { PlannerNotesPad } from './PlannerNotesPad';
import { PlannerDayCategoryDonut } from './PlannerDayCategoryDonut';
import { TarefasAgendaPlannerDayList } from './TarefasAgendaPlannerDayList';

const WEEKDAY_LONG = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' });
const MONTH_LONG = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const DAY_NUM = new Intl.DateTimeFormat('pt-BR', { day: 'numeric' });

type Props = {
    dayFocus: Date;
    tasks: LifeTask[];
    daySlots: AgendaTaskSlot[];
    projectSpans: AgendaProjectSpan[];
    categories: LifeTaskCategory[];
    onViewTask: (id: string) => void;
    onViewProject: (project: LifeProject) => void;
    onToggleDone: (task: LifeTask) => void;
    toggleBusyId: string | null;
    onScheduleSlot: (dayKey: string, startMin: number, allDay: boolean) => void;
    className?: string;
};

function TopThreeList({
    topThree,
    categories,
    onViewTask
}: {
    topThree: LifeTask[];
    categories: LifeTaskCategory[];
    onViewTask: (id: string) => void;
}) {
    const slots = [0, 1, 2];
    return (
        <ol className="tarefas-agenda-day-spread__top3">
            {slots.map((i) => {
                const t = topThree[i];
                const period = t ? formatTaskPeriodOnCard(t) : null;
                if (!t) {
                    return (
                        <li key={`empty-${i}`} className="tarefas-agenda-planner-top3__slot is-empty">
                            <span className="tarefas-agenda-planner-top3__rank" aria-hidden>
                                {i + 1}
                            </span>
                            <span className="tarefas-agenda-planner-top3__placeholder">—</span>
                        </li>
                    );
                }
                return (
                    <li key={t.id}>
                        <button
                            type="button"
                            className="tarefas-agenda-planner-top3__row"
                            style={
                                {
                                    '--planner-accent': taskCategoryColor(t, categories)
                                } as CSSProperties
                            }
                            onClick={() => onViewTask(t.id)}
                        >
                            <span className="tarefas-agenda-planner-top3__rank" aria-hidden>
                                {i + 1}
                            </span>
                            <span className="tarefas-agenda-planner-top3__body">
                                <span className="tarefas-agenda-planner-top3__title">{t.title}</span>
                                {period ? (
                                    <span className="tarefas-agenda-planner-top3__time">{period}</span>
                                ) : t.dueTimeStart ? (
                                    <span className="tarefas-agenda-planner-top3__time">{t.dueTimeStart}</span>
                                ) : null}
                            </span>
                        </button>
                    </li>
                );
            })}
        </ol>
    );
}

export function TarefasAgendaDaySpread({
    dayFocus,
    tasks,
    daySlots,
    projectSpans,
    categories,
    onViewTask,
    onViewProject,
    onToggleDone,
    toggleBusyId,
    onScheduleSlot,
    className = ''
}: Props) {
    const dayKey = toDateKey(dayFocus);
    const todayKey = toDateKey(new Date());
    const topThree = plannerTopThree(tasks, dayKey);
    const { notes, setNotes } = usePlannerDayNotes(dayKey);

    return (
        <section
            className={`tarefas-agenda-day-spread${className ? ` ${className}` : ''}`}
            aria-label="Página do dia"
        >
            <header className="tarefas-agenda-day-spread__head">
                <div className="tarefas-agenda-day-spread__head-text">
                    <p className="tarefas-agenda-day-spread__weekday">
                        {WEEKDAY_LONG.format(dayFocus)}
                        {dayKey === todayKey ? (
                            <span className="tarefas-agenda-day-spread__weekday-today">Hoje</span>
                        ) : null}
                    </p>
                    <h2 className="tarefas-agenda-day-spread__date">
                        <span className="tarefas-agenda-day-spread__date-num">{DAY_NUM.format(dayFocus)}</span>
                        <span className="tarefas-agenda-day-spread__date-sub">{MONTH_LONG.format(dayFocus)}</span>
                    </h2>
                </div>
                <PlannerDayCategoryDonut slots={daySlots} categories={categories} />
            </header>

            <div className="tarefas-agenda-day-spread__layout">
                <div className="tarefas-agenda-day-spread__agenda">
                    <TarefasAgendaPlannerDayList
                        dayKey={dayKey}
                        slots={daySlots}
                        projectSpans={projectSpans}
                        categories={categories}
                        onViewTask={onViewTask}
                        onViewProject={onViewProject}
                        onToggleDone={onToggleDone}
                        toggleBusyId={toggleBusyId}
                        onAddTimed={() => onScheduleSlot(dayKey, AGENDA_HOUR_START * 60, false)}
                    />
                </div>

                <div className="tarefas-agenda-day-spread__lower">
                    <div className="tarefas-agenda-day-spread__card tarefas-agenda-day-spread__card--top3">
                        <h3 className="tarefas-agenda-planner-block-title tarefas-agenda-day-spread__card-title">
                            <MaterialIcon name="emoji_events" variant="app" opticalSize={18} />
                            Top prioridades
                        </h3>
                        <TopThreeList topThree={topThree} categories={categories} onViewTask={onViewTask} />
                    </div>

                    <PlannerNotesPad
                        variant="day"
                        storageId={`planner-day-notes-${dayKey}`}
                        notes={notes}
                        onNotesChange={setNotes}
                    />
                </div>
            </div>
        </section>
    );
}