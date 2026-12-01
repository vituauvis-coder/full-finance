import type { CSSProperties } from 'react';
import { displayGoogleAgendaTitle, GOOGLE_AGENDA_KIND } from '@motor/tarefas/google-agenda-classify.js';
import type { LifeProject } from '../../types';
import { formatAgendaProjectPeriod } from '../../domain/agendaProjects';
import type { AgendaProjectSpan } from '../../domain/agendaProjects';
import { isGoogleMeetingLockTask } from '../../domain/googleCalendarAgenda';
import { projetosCategoryColor, taskCategoryColor } from '../../domain/tarefasHome';
import { normalizeTaskStatus } from '../../domain/taskStatuses';
import { formatMinutesAsTime, type AgendaTaskSlot } from '../../domain/tarefasAgenda';
import { formatTaskPeriodOnCard, taskCarryOverVisible } from '../../domain/taskScheduleDates';
import type { LifeTask, LifeTaskCategory } from '../../types';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';

type Props = {
    dayKey: string;
    slots: AgendaTaskSlot[];
    projectSpans: AgendaProjectSpan[];
    categories: LifeTaskCategory[];
    onViewTask: (id: string) => void;
    onViewProject: (project: LifeProject) => void;
    onToggleDone: (task: LifeTask) => void;
    toggleBusyId: string | null;
    onAddTimed: () => void;
};

function slotTimeLabel(slot: AgendaTaskSlot): string {
    if (slot.allDay) return 'Dia inteiro';
    const start = formatMinutesAsTime(slot.startMin);
    const end = formatMinutesAsTime(slot.endMin);
    if (end === start) return start;
    return `${start} – ${end}`;
}

function sortSlots(slots: AgendaTaskSlot[]): AgendaTaskSlot[] {
    return [...slots].sort((a, b) => {
        if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
        return a.startMin - b.startMin || a.task.title.localeCompare(b.task.title, 'pt-BR');
    });
}

export function TarefasAgendaPlannerDayList({
    dayKey,
    slots,
    projectSpans,
    categories,
    onViewTask,
    onViewProject,
    onToggleDone,
    toggleBusyId,
    onAddTimed
}: Props) {
    const ordered = sortSlots(slots);
    const projects = projectSpans.filter((s) => dayKey >= s.startKey && dayKey <= s.endKey);

    return (
        <div className="tarefas-agenda-planner-list">
            <header className="tarefas-agenda-planner-list__head">
                <h3 className="tarefas-agenda-planner-block-title tarefas-agenda-planner-list__head-title">
                    <MaterialIcon name="view_agenda" variant="app" opticalSize={18} />
                    Agenda
                </h3>
                <button type="button" className="tarefas-agenda-planner-list__add" onClick={onAddTimed}>
                    <MaterialIcon name="add" variant="app" opticalSize={18} />
                    Horário
                </button>
            </header>
            <ul className="tarefas-agenda-planner-list__items">
                {projects.map((span) => {
                    const accent = projetosCategoryColor(categories);
                    const period = formatAgendaProjectPeriod(span.startKey, span.endKey);
                    return (
                        <li key={span.project.id}>
                            <button
                                type="button"
                                className="tarefas-agenda-planner-list__row tarefas-agenda-planner-list__row--project"
                                style={{ '--list-accent': accent } as CSSProperties}
                                onClick={() => onViewProject(span.project)}
                            >
                                <span className="tarefas-agenda-planner-list__time tarefas-agenda-planner-list__time--range">
                                    {period}
                                </span>
                                <span className="tarefas-agenda-planner-list__main">
                                    <span className="tarefas-agenda-planner-list__title">{span.project.title}</span>
                                    <span
                                        className="tarefas-agenda-planner-list__tag tarefas-agenda-planner-list__tag--area"
                                        style={{ '--list-accent': accent } as CSSProperties}
                                    >
                                        Projeto
                                    </span>
                                </span>
                                <span className="tarefas-agenda-planner-list__actions" aria-hidden />
                            </button>
                        </li>
                    );
                })}
                {ordered.map((slot) => {
                    const t = slot.task;
                    const done = normalizeTaskStatus(t.status) === 'feita';
                    const busy = toggleBusyId === t.id;
                    const meeting = isGoogleMeetingLockTask(t);
                    const accent = taskCategoryColor(t, categories);
                    const areaLabel =
                        t.categoryLabel ?? categories.find((c) => c.id === t.categoryId)?.label ?? null;
                    const title = meeting
                        ? displayGoogleAgendaTitle(
                              t.title,
                              t.googleCalendarLabel ?? '',
                              GOOGLE_AGENDA_KIND.MEETING_LOCK
                          )
                        : t.title;
                    const time = slotTimeLabel(slot);
                    const periodLabel = formatTaskPeriodOnCard(t);
                    const tagLabel = meeting ? 'Reunião' : areaLabel;
                    return (
                        <li key={`${slot.task.id}-${slot.startMin}`}>
                            <article
                                className={`tarefas-agenda-planner-list__row${
                                    meeting ? ' is-meeting' : ''
                                }${done ? ' is-done' : ''}`}
                                style={{ '--list-accent': accent } as CSSProperties}
                            >
                                <span className="tarefas-agenda-planner-list__time">{time}</span>
                                <span className="tarefas-agenda-planner-list__main">
                                    <button
                                        type="button"
                                        className="tarefas-agenda-planner-list__title-btn"
                                        onClick={() => onViewTask(t.id)}
                                    >
                                        <span className="tarefas-agenda-planner-list__title">{title}</span>
                                    </button>
                                    {tagLabel ? (
                                        <span
                                            className="tarefas-agenda-planner-list__tag tarefas-agenda-planner-list__tag--area"
                                            style={{ '--list-accent': accent } as CSSProperties}
                                        >
                                            {tagLabel}
                                        </span>
                                    ) : null}
                                    {t.taskSource !== 'google_calendar' &&
                                    periodLabel &&
                                    (periodLabel.includes('–') || taskCarryOverVisible(t)) ? (
                                        <span className="tarefas-agenda-planner-list__period">
                                            {periodLabel}
                                            {taskCarryOverVisible(t) ? (
                                                <span className="tarefas-agenda-planner-list__carry"> continua</span>
                                            ) : null}
                                        </span>
                                    ) : null}
                                </span>
                                <span className="tarefas-agenda-planner-list__actions">
                                    {!meeting && t.taskSource !== 'google_calendar' ? (
                                        <button
                                            type="button"
                                            className="tarefas-agenda-planner-list__done"
                                            disabled={busy}
                                            aria-label={done ? 'Desmarcar' : 'Concluir'}
                                            onClick={() => void onToggleDone(t)}
                                        >
                                            <MaterialIcon
                                                name={done ? 'check_circle' : 'radio_button_unchecked'}
                                                variant="app"
                                                opticalSize={20}
                                                filled={done}
                                            />
                                        </button>
                                    ) : null}
                                </span>
                            </article>
                        </li>
                    );
                })}
                {!ordered.length && !projects.length ? (
                    <li className="tarefas-agenda-planner-list__empty">Nada agendado — use Horário para criar.</li>
                ) : null}
            </ul>
        </div>
    );
}