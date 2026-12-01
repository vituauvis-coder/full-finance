import type { AgendaProjectSpan } from '../../domain/agendaProjects';
import { formatAgendaProjectPeriod, projectDaySegment } from '../../domain/agendaProjects';
import { projetosCategoryColor, taskCategoryColor } from '../../domain/tarefasHome';
import { monthMatrix, parseLocalDate, toDateKey, type AgendaTaskSlot } from '../../domain/tarefasAgenda';
import type { LifeProject, LifeTaskCategory } from '../../types';

const WEEKDAY_HEADERS = ['seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.', 'dom.'];

type Props = {
    monthAnchor: Date;
    slots: AgendaTaskSlot[];
    projectSpans?: AgendaProjectSpan[];
    categories: LifeTaskCategory[];
    onViewTask: (id: string) => void;
    onViewProject: (project: LifeProject) => void;
    onPickDay: (dayKey: string) => void;
};

export function TarefasAgendaMonthGrid({
    monthAnchor,
    slots,
    projectSpans = [],
    categories,
    onViewTask,
    onViewProject,
    onPickDay
}: Props) {
    const cells = monthMatrix(monthAnchor);
    const todayKey = toDateKey(new Date());

    const byDay = new Map<string, AgendaTaskSlot[]>();
    for (const slot of slots) {
        const list = byDay.get(slot.dayKey) ?? [];
        list.push(slot);
        byDay.set(slot.dayKey, list);
    }

    return (
        <div className="tarefas-agenda-month" role="grid" aria-label="Mês">
            {WEEKDAY_HEADERS.map((wd) => (
                <span key={wd} className="tarefas-agenda-month__wd" role="columnheader">
                    {wd}
                </span>
            ))}
            {cells.map((cell) => {
                const dayProjects = projectSpans.filter(
                    (s) => projectDaySegment(cell.key, s.startKey, s.endKey) !== 'none'
                );
                const daySlots = (byDay.get(cell.key) ?? []).slice(0, Math.max(0, 4 - dayProjects.length));
                const extra = (byDay.get(cell.key)?.length ?? 0) - daySlots.length;
                const dom = parseLocalDate(cell.key).getDate();
                return (
                    <button
                        key={cell.key}
                        type="button"
                        role="gridcell"
                        className={`tarefas-agenda-month__cell${
                            !cell.inMonth ? ' is-other' : ''
                        }${cell.isToday ? ' is-today' : ''}`}
                        onClick={() => onPickDay(cell.key)}
                    >
                        <span className="tarefas-agenda-month__dom">{dom}</span>
                        <ul className="tarefas-agenda-month__chips" aria-label={`Tarefas em ${cell.key}`}>
                            {dayProjects.map((span) => {
                                const segment = projectDaySegment(cell.key, span.startKey, span.endKey);
                                const accent = projetosCategoryColor(categories);
                                const label =
                                    segment === 'start' || segment === 'single'
                                        ? span.project.title
                                        : '·';
                                return (
                                    <li key={`proj-${span.project.id}`}>
                                        <button
                                            type="button"
                                            className={`tarefas-agenda-month__chip tarefas-agenda-month__chip--project tarefas-agenda-month__chip--${segment}`}
                                            style={{ '--agenda-block-accent': accent } as React.CSSProperties}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onViewProject(span.project);
                                            }}
                                        >
                                            {segment === 'start' || segment === 'single' ? (
                                                <>
                                                    <span className="tarefas-agenda-month__chip-title">{label}</span>
                                                    <span className="tarefas-agenda-month__chip-cat tarefas-agenda-month__chip-cat--proj">
                                                        Projeto
                                                    </span>
                                                    <span className="tarefas-agenda-month__chip-period">
                                                        {formatAgendaProjectPeriod(span.startKey, span.endKey)}
                                                    </span>
                                                </>
                                            ) : (
                                                label
                                            )}
                                        </button>
                                    </li>
                                );
                            })}
                            {daySlots.map((s) => {
                                const accent = taskCategoryColor(s.task, categories);
                                const catLabel =
                                    s.task.categoryLabel ??
                                    categories.find((c) => c.id === s.task.categoryId)?.label ??
                                    null;
                                return (
                                    <li key={s.task.id}>
                                        <span
                                            role="button"
                                            tabIndex={0}
                                            className="tarefas-agenda-month__chip"
                                            style={{ '--agenda-block-accent': accent } as React.CSSProperties}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onViewTask(s.task.id);
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    onViewTask(s.task.id);
                                                }
                                            }}
                                        >
                                            <span className="tarefas-agenda-month__chip-title">{s.task.title}</span>
                                            {catLabel ? (
                                                <span className="tarefas-agenda-month__chip-cat">{catLabel}</span>
                                            ) : null}
                                        </span>
                                    </li>
                                );
                            })}
                            {extra > 0 ? (
                                <li className="tarefas-agenda-month__more">+{extra}</li>
                            ) : null}
                        </ul>
                    </button>
                );
            })}
        </div>
    );
}