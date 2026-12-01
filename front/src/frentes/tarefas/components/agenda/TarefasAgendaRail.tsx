import { Link } from 'react-router-dom';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { projectBoardLabel, normalizeProjectBoardStatus } from '../../domain/projectBoard';
import { projetosCategoryColor, taskCategoryColor } from '../../domain/tarefasHome';
import { normalizeTaskStatus } from '../../domain/taskStatuses';
import {
    categoryHoursThisWeek,
    formatTaskTimeWindow,
    monthMatrix,
    parseLocalDate,
    startOfWeekMonday,
    toDateKey
} from '../../domain/tarefasAgenda';
import type { AgendaTaskSlot } from '../../domain/tarefasAgenda';
import { formatAgendaProjectPeriodFromProject } from '../../domain/agendaProjects';
import type { LifeProject, LifeTask, LifeTaskCategory } from '../../types';

const MONTH_FMT = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });

type Props = {
    weekStart: Date;
    monthAnchor: Date;
    slots: AgendaTaskSlot[];
    categories: LifeTaskCategory[];
    hiddenCategoryIds: Set<string>;
    todayTasks: LifeTask[];
    ongoingProjects: LifeProject[];
    backlog: LifeTask[];
    onToggleCategory: (id: string) => void;
    onPickDate: (dayKey: string) => void;
    onOpenTask: (id: string) => void;
    onToggleDone: (task: LifeTask) => void;
    toggleBusyId: string | null;
    onBacklogPointerDown?: (e: React.PointerEvent<HTMLElement>, task: LifeTask, accent: string) => void;
    draggingTaskId?: string | null;
    shouldBlockTaskOpen?: () => boolean;
};

export function TarefasAgendaRail({
    weekStart,
    monthAnchor,
    slots,
    categories,
    hiddenCategoryIds,
    todayTasks,
    ongoingProjects,
    backlog,
    onToggleCategory,
    onPickDate,
    onOpenTask,
    onToggleDone,
    toggleBusyId,
    onBacklogPointerDown,
    draggingTaskId,
    shouldBlockTaskOpen
}: Props) {
    const cells = monthMatrix(monthAnchor);
    const totalHours = categoryHoursThisWeek(slots, null);
    const splitDen = totalHours > 0 ? totalHours : 1;

    return (
        <aside className="tarefas-agenda-rail" aria-label="Painel da agenda">
            <div className="tarefas-agenda-rail__month">
                <p className="tarefas-agenda-rail__month-title">{MONTH_FMT.format(monthAnchor)}</p>
                <div className="tarefas-agenda-rail__mini-cal" role="grid" aria-label="Calendário">
                    {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((wd, i) => (
                        <span key={`${wd}-${i}`} className="tarefas-agenda-rail__mini-wd" aria-hidden>
                            {wd}
                        </span>
                    ))}
                    {cells.map((cell) => (
                        <button
                            key={cell.key}
                            type="button"
                            role="gridcell"
                            className={`tarefas-agenda-rail__mini-day${
                                !cell.inMonth ? ' is-other' : ''
                            }${cell.isToday ? ' is-today' : ''}${
                                weekContainsDay(cell.key, weekStart) ? ' is-week' : ''
                            }`}
                            onClick={() => onPickDate(cell.key)}
                        >
                            {parseLocalDate(cell.key).getDate()}
                        </button>
                    ))}
                </div>
            </div>

            {ongoingProjects.length ? (
                <section className="tarefas-agenda-rail__section" aria-label="Projetos em andamento">
                    <header className="tarefas-agenda-rail__section-head">
                        <span>Projetos em andamento</span>
                        <Link to="/tarefas/projetos" className="tarefas-agenda-rail__section-link">
                            Ver todos
                        </Link>
                    </header>
                    <ul className="tarefas-agenda-rail__projects">
                        {ongoingProjects.map((p) => {
                            const phase = normalizeProjectBoardStatus(p.boardStatus);
                            const accent = projetosCategoryColor(categories);
                            const period = formatAgendaProjectPeriodFromProject(p);
                            return (
                                <li key={p.id}>
                                    <Link
                                        to={`/tarefas/projetos?p=${encodeURIComponent(p.id)}`}
                                        className="tarefas-agenda-rail__project"
                                        style={{ '--proj-accent': accent } as React.CSSProperties}
                                    >
                                        <span className="tarefas-agenda-rail__project-accent" aria-hidden />
                                        <span className="tarefas-agenda-rail__project-body">
                                            <span className="tarefas-agenda-rail__project-title">{p.title}</span>
                                            {period ? (
                                                <span className="tarefas-agenda-rail__project-period">{period}</span>
                                            ) : null}
                                        </span>
                                        <span className="tarefas-agenda-rail__project-phase">{projectBoardLabel(phase)}</span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            ) : null}

            <section className="tarefas-agenda-rail__section" aria-label="Tarefas de hoje">
                <header className="tarefas-agenda-rail__section-head">
                    <span>Hoje</span>
                    {todayTasks.length ? (
                        <span className="tarefas-agenda-rail__hours-pill">{todayTasks.length}</span>
                    ) : null}
                </header>
                <ul className="tarefas-agenda-rail__today-scroll">
                    {todayTasks.length ? (
                        todayTasks.map((t) => (
                            <TodayRow
                                key={t.id}
                                task={t}
                                categories={categories}
                                busy={toggleBusyId === t.id}
                                onToggleDone={onToggleDone}
                                onOpenTask={onOpenTask}
                            />
                        ))
                    ) : (
                        <li className="tarefas-agenda-rail__hint">Nada com data de hoje. Agende na grade ou no quadro.</li>
                    )}
                </ul>
            </section>

            <section className="tarefas-agenda-rail__section" aria-label="Tempo na semana">
                <header className="tarefas-agenda-rail__section-head">
                    <span>Tempo na semana</span>
                    <span className="tarefas-agenda-rail__hours-pill">{totalHours}h</span>
                </header>
                <ul className="tarefas-agenda-rail__cats">
                    {categories.map((cat) => {
                        const hidden = hiddenCategoryIds.has(cat.id);
                        const hours = categoryHoursThisWeek(slots, cat.id);
                        const pct = hours > 0 ? Math.round((hours / splitDen) * 100) : 0;
                        return (
                            <li key={cat.id}>
                                <button
                                    type="button"
                                    className={`tarefas-agenda-rail__cat${hidden ? ' is-off' : ''}`}
                                    onClick={() => onToggleCategory(cat.id)}
                                    aria-pressed={!hidden}
                                >
                                    <span className="tarefas-agenda-rail__cat-top">
                                        <span className="tarefas-agenda-rail__cat-dot" style={{ background: cat.color }} />
                                        <span className="tarefas-agenda-rail__cat-label">{cat.label}</span>
                                        <span className="tarefas-agenda-rail__cat-hours">{hours}h</span>
                                    </span>
                                    {hours > 0 ? (
                                        <span className="tarefas-agenda-rail__cat-track" aria-hidden>
                                            <span
                                                className="tarefas-agenda-rail__cat-fill"
                                                style={{ width: `${Math.max(4, pct)}%`, background: cat.color }}
                                            />
                                        </span>
                                    ) : null}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </section>

            {backlog.length ? (
                <section className="tarefas-agenda-rail__section" aria-label="Sem data">
                    <header className="tarefas-agenda-rail__section-head">
                        <span>Sem data</span>
                        <span className="tarefas-agenda-rail__section-hint">Arraste</span>
                    </header>
                    <ul className="tarefas-agenda-rail__backlog">
                        {backlog.map((t) => {
                            const accent = taskCategoryColor(t, categories);
                            return (
                                <li key={t.id}>
                                    <button
                                        type="button"
                                        className={`tarefas-agenda-rail__task-line tarefas-agenda-rail__task-line--draggable${
                                            draggingTaskId === t.id ? ' is-dragging' : ''
                                        }`}
                                        title="Arraste para a grade para definir data e horário"
                                        onPointerDown={(e) => onBacklogPointerDown?.(e, t, accent)}
                                        onClick={() => {
                                            if (shouldBlockTaskOpen?.()) return;
                                            onOpenTask(t.id);
                                        }}
                                    >
                                        <MaterialIcon name="drag_indicator" variant="app" opticalSize={18} />
                                        {t.title}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            ) : null}
        </aside>
    );
}

function TodayRow({
    task,
    categories,
    busy,
    onToggleDone,
    onOpenTask
}: {
    task: LifeTask;
    categories: LifeTaskCategory[];
    busy: boolean;
    onToggleDone: (task: LifeTask) => void;
    onOpenTask: (id: string) => void;
}) {
    const isDone = normalizeTaskStatus(task.status) === 'feita';
    const accent = taskCategoryColor(task, categories);
    const when = formatTaskTimeWindow(task);

    return (
        <li className={`tarefas-agenda-rail__today-row${isDone ? ' is-done' : ''}`}>
            <button
                type="button"
                className="tarefas-agenda-rail__today-check"
                disabled={busy}
                aria-label={isDone ? `Marcar «${task.title}» como pendente` : `Concluir «${task.title}»`}
                onClick={(e) => {
                    e.stopPropagation();
                    onToggleDone(task);
                }}
            >
                <MaterialIcon
                    name={isDone ? 'check_circle' : 'radio_button_unchecked'}
                    variant="app"
                    opticalSize={20}
                    weight={isDone ? 480 : 400}
                    filled={isDone}
                />
            </button>
            <button
                type="button"
                className="tarefas-agenda-rail__today-body"
                style={{ '--today-accent': accent } as React.CSSProperties}
                onClick={() => onOpenTask(task.id)}
            >
                <span className="tarefas-agenda-rail__today-title">{task.title}</span>
                <span className="tarefas-agenda-rail__today-when">{when}</span>
            </button>
        </li>
    );
}

function weekContainsDay(dayKey: string, weekStart: Date): boolean {
    const d = parseLocalDate(dayKey);
    const w = startOfWeekMonday(d);
    return toDateKey(w) === toDateKey(weekStart);
}