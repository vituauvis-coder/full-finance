import type { CSSProperties } from 'react';
import type { AgendaProjectSpan } from '../../domain/agendaProjects';
import { dayActivityCount } from '../../domain/plannerAgenda';
import { taskCategoryColor } from '../../domain/tarefasHome';
import { monthMatrix, parseLocalDate, toDateKey, type AgendaTaskSlot } from '../../domain/tarefasAgenda';
import type { LifeProject, LifeTask, LifeTaskCategory } from '../../types';
import type { useAgendaBlockDrag } from '../../hooks/useAgendaBlockDrag';
import { usePlannerMonthNotes, monthNotesKey } from '../../hooks/usePlannerMonthNotes';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { PlannerNotesPad } from './PlannerNotesPad';
import { TarefasAgendaDaySpread } from './TarefasAgendaDaySpread';

const MONTH_SHORT = new Intl.DateTimeFormat('pt-BR', { month: 'short' });
const WEEKDAY_HEADERS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

type DragApi = ReturnType<typeof useAgendaBlockDrag>;

type Props = {
    monthAnchor: Date;
    dayFocus: Date;
    tasks: LifeTask[];
    monthSlots: AgendaTaskSlot[];
    daySlots: AgendaTaskSlot[];
    projectSpans: AgendaProjectSpan[];
    categories: LifeTaskCategory[];
    drag: DragApi;
    onPickDay: (dayKey: string) => void;
    onViewTask: (id: string) => void;
    onViewProject: (project: LifeProject) => void;
    onToggleDone: (task: LifeTask) => void;
    toggleBusyId: string | null;
    onScheduleSlot: (dayKey: string, startMin: number, allDay: boolean) => void;
};

const RING_COUNT = 6;

export function TarefasAgendaPlannerView({
    monthAnchor,
    dayFocus,
    tasks,
    monthSlots,
    daySlots,
    projectSpans,
    categories,
    drag: _drag,
    onPickDay,
    onViewTask,
    onViewProject,
    onToggleDone,
    toggleBusyId,
    onScheduleSlot
}: Props) {
    const dayKey = toDateKey(dayFocus);
    const cells = monthMatrix(monthAnchor);
    const { notes: monthNotes, setNotes: setMonthNotes } = usePlannerMonthNotes(monthAnchor);
    const monthNoteId = `planner-month-notes-${monthNotesKey(monthAnchor)}`;
    const slotsByDay = new Map<string, AgendaTaskSlot[]>();
    for (const s of monthSlots) {
        const list = slotsByDay.get(s.dayKey) ?? [];
        list.push(s);
        slotsByDay.set(s.dayKey, list);
    }

    return (
        <div className="tarefas-agenda-planner" aria-label="Visão planner">
            <section className="tarefas-agenda-planner__month" aria-label="Mês">
                <div className="tarefas-agenda-planner__month-body">
                    <div className="tarefas-agenda-planner__spine-col" aria-hidden>
                        <div className="tarefas-agenda-planner__rings">
                            {Array.from({ length: RING_COUNT }, (_, i) => (
                                <span key={i} className="tarefas-agenda-planner__ring" />
                            ))}
                        </div>
                    </div>
                    <div className="tarefas-agenda-planner__month-inner">
                        <header className="tarefas-agenda-planner__month-head">
                            <h3 className="tarefas-agenda-planner-block-title tarefas-agenda-planner__month-head-title">
                                <MaterialIcon name="calendar_month" variant="app" opticalSize={18} />
                                Calendário
                            </h3>
                            <span className="tarefas-agenda-planner__month-tag">
                                <span className="tarefas-agenda-planner__month-tag-m">
                                    {MONTH_SHORT.format(monthAnchor)}
                                </span>
                                <span className="tarefas-agenda-planner__month-tag-y">{monthAnchor.getFullYear()}</span>
                            </span>
                        </header>
                    <div className="tarefas-agenda-planner__month-grid" role="grid">
                        {WEEKDAY_HEADERS.map((wd) => (
                            <span key={wd} className="tarefas-agenda-planner__wd" role="columnheader">
                                {wd}
                            </span>
                        ))}
                        {cells.map((cell) => {
                            const count = dayActivityCount(tasks, cell.key);
                            const isSelected = cell.key === dayKey;
                            const cellSlots = slotsByDay.get(cell.key) ?? [];
                            const dots = cellSlots.slice(0, 5);
                            const wash =
                                cellSlots.length > 0
                                    ? taskCategoryColor(cellSlots[0].task, categories)
                                    : undefined;
                            return (
                                <button
                                    key={cell.key}
                                    type="button"
                                    role="gridcell"
                                    className={`tarefas-agenda-planner__month-day${
                                        !cell.inMonth ? ' is-other' : ''
                                    }${cell.isToday ? ' is-today' : ''}${isSelected ? ' is-selected' : ''}${
                                        count > 0 ? ' has-items' : ''
                                    }`}
                                    style={
                                        wash
                                            ? ({
                                                  '--day-wash': wash
                                              } as CSSProperties)
                                            : undefined
                                    }
                                    aria-current={isSelected ? 'date' : undefined}
                                    onClick={() => onPickDay(cell.key)}
                                >
                                    <span className="tarefas-agenda-planner__dom">{parseLocalDate(cell.key).getDate()}</span>
                                    {count > 0 ? (
                                        <span className="tarefas-agenda-planner__dots" aria-label={`${count} itens`}>
                                            {dots.map((s) => (
                                                <span
                                                    key={s.task.id}
                                                    className="tarefas-agenda-planner__dot"
                                                    style={{
                                                        background: taskCategoryColor(s.task, categories)
                                                    }}
                                                    aria-hidden
                                                />
                                            ))}
                                            {count > dots.length ? (
                                                <span className="tarefas-agenda-planner__more">+{count - dots.length}</span>
                                            ) : null}
                                        </span>
                                    ) : null}
                                </button>
                            );
                        })}
                    </div>
                </div>
                </div>
                <PlannerNotesPad
                    variant="month"
                    storageId={monthNoteId}
                    notes={monthNotes}
                    onNotesChange={setMonthNotes}
                />
            </section>

            <div className="tarefas-agenda-planner__spine" aria-hidden>
                <span className="tarefas-agenda-planner__spine-shadow" />
            </div>

            <TarefasAgendaDaySpread
                className="tarefas-agenda-planner__day-page"
                dayFocus={dayFocus}
                tasks={tasks}
                daySlots={daySlots}
                projectSpans={projectSpans}
                categories={categories}
                onViewTask={onViewTask}
                onViewProject={onViewProject}
                onToggleDone={onToggleDone}
                toggleBusyId={toggleBusyId}
                onScheduleSlot={onScheduleSlot}
            />
        </div>
    );
}