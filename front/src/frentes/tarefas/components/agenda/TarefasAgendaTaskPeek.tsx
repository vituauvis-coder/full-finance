import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { Dialog, DialogBody, DialogFooter, DialogPanel } from '../../../../components/ui/dialog';
import { findCategoryByKind } from '../../domain/fixedCategories';
import {
    GOOGLE_AGENDA_KIND_LABELS,
    isGoogleCalendarTaskId,
} from '../../domain/googleCalendarAgenda';
import type { GoogleAgendaKind } from '../../api/googleCalendar';
import { taskCategoryColor } from '../../domain/tarefasHome';
import { formatDateCompactPt } from '../../../../lib/calendarUi';
import { schedulePickerFromTask } from '../../domain/taskScheduleDates';
import { normalizeTaskPriority } from '../../domain/taskPriority';
import { TASK_STATUSES, TASK_STATUS_KEYS, normalizeTaskStatus } from '../../domain/taskStatuses';
import { isTripChecklistTaskId } from '../../domain/tripChecklistTasks';
import type { LifeTask, LifeTaskCategory, TarefaPriority } from '../../types';
import { DetailColorSelect } from '../DetailColorSelect';
import { TarefasDetailDialogHeader } from '../TarefasDetailDialogHeader';
import { buildTaskCategoryOptions, buildTaskPriorityOptions } from '../taskDetailFormHelpers';

type Props = {
    open: boolean;
    task: LifeTask | null;
    categories: LifeTaskCategory[];
    categoryBusy?: boolean;
    saveError?: string | null;
    onClose: () => void;
    onEdit: () => void;
    onCategoryChange?: (task: LifeTask, categoryId: string) => void;
    onPriorityChange?: (task: LifeTask, priority: string) => void;
    onAgendaKindChange?: (task: LifeTask, kind: GoogleAgendaKind) => void;
};

const GOOGLE_KIND_OPTIONS = (['google_event', 'google_task', 'meeting_lock'] as const).map((kind) => ({
    id: kind,
    label: GOOGLE_AGENDA_KIND_LABELS[kind],
    color: '#8a9098'
}));

function scheduleLabelForTask(
    startDate?: string | null,
    dueDate?: string | null
): { label: string; hasValue: boolean } {
    const { from, to } = schedulePickerFromTask(
        startDate ? String(startDate).slice(0, 10) : '',
        dueDate ? String(dueDate).slice(0, 10) : ''
    );
    if (!from && !to) return { label: 'Sem data', hasValue: false };
    if (from === to || !startDate) return { label: formatDateCompactPt(to || from), hasValue: true };
    return { label: `${formatDateCompactPt(from)} – ${formatDateCompactPt(to)}`, hasValue: true };
}

function ScheduleReadonlyCell({
    dueDateLabel,
    isTripTask,
    dueTimeStart,
    dueTimeEnd,
    hasValue
}: {
    dueDateLabel: string;
    isTripTask: boolean;
    dueTimeStart?: string | null;
    dueTimeEnd?: string | null;
    hasValue: boolean;
}) {
    return (
        <div
            className={`tarefas-detail__field tarefas-detail__field--schedule${hasValue ? ' has-value' : ''}`}
        >
            <span className="tarefas-detail__meta-kicker">Período e horário</span>
            <div className="tarefas-detail__schedule-readonly" aria-readonly="true">
                <span className="tarefas-detail__schedule-readonly-date">{dueDateLabel}</span>
                {!isTripTask ? (
                    <span className="tarefas-detail__schedule-readonly-time">
                        {dueTimeStart ? (
                            <>
                                {dueTimeStart}
                                {dueTimeEnd ? ` – ${dueTimeEnd}` : ''}
                            </>
                        ) : hasValue ? (
                            'Dia inteiro'
                        ) : null}
                    </span>
                ) : null}
            </div>
        </div>
    );
}

export function TarefasAgendaTaskPeek({
    open,
    task,
    categories,
    categoryBusy,
    saveError,
    onClose,
    onEdit,
    onCategoryChange,
    onPriorityChange,
    onAgendaKindChange
}: Props) {
    const navigate = useNavigate();
    const categoryOptions = useMemo(() => buildTaskCategoryOptions(categories), [categories]);
    const priorityOptions = useMemo(() => buildTaskPriorityOptions(), []);

    if (!open || !task) return null;

    const isTripTask = isTripChecklistTaskId(task.id);
    const viagensArea = findCategoryByKind(categories, 'viagens');
    const projetosArea = findCategoryByKind(categories, 'projetos');
    const accent = taskCategoryColor(task, categories);
    const status = normalizeTaskStatus(task.status);
    const priority = normalizeTaskPriority(task.priority) as TarefaPriority;
    const isGoogle = isGoogleCalendarTaskId(task.id);
    const canEditFields =
        Boolean(onCategoryChange) && (isGoogle || (!isTripTask && !task.projectId));
    const areaLabel = task.categoryLabel ?? categories.find((c) => c.id === task.categoryId)?.label ?? 'Área';
    const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
    const subDone = subtasks.filter((s) => s.done).length;
    const subPct = subtasks.length ? Math.round((subDone / subtasks.length) * 100) : 0;

    const schedule = scheduleLabelForTask(task.startDate, task.dueDate);

    const categorySelectValue = task.categoryId ?? '';

    return (
        <Dialog open={open} onClose={onClose} id="tarefas-agenda-peek-dialog">
            <DialogPanel size="lg" className="tarefas-detail-dialog tarefas-agenda-peek-panel">
                <div
                    className="tarefas-agenda-peek-panel__accent"
                    style={{ '--peek-accent': accent } as React.CSSProperties}
                    aria-hidden
                />
                <TarefasDetailDialogHeader title="Detalhe da tarefa" />
                <DialogBody>
                    <article className="tarefas-detail tarefas-detail--view" aria-label={task.title}>
                        <div className="tarefas-detail__status-row" role="group" aria-label="Status">
                            {TASK_STATUS_KEYS.map((key) => (
                                <span
                                    key={key}
                                    className={`tarefas-detail__status${status === key ? ' is-active' : ''}`}
                                    aria-current={status === key ? 'true' : undefined}
                                >
                                    {TASK_STATUSES[key].label}
                                </span>
                            ))}
                        </div>

                        <h2 className="tarefas-detail__title tarefas-detail__title--view">{task.title}</h2>

                        <div className="tarefas-detail__meta-row">
                            {isTripTask && viagensArea ? (
                                <DetailColorSelect
                                    label="Área"
                                    variant="category"
                                    value={viagensArea.id}
                                    options={[
                                        {
                                            id: viagensArea.id,
                                            label: task.categoryLabel ?? viagensArea.label,
                                            color: viagensArea.color
                                        }
                                    ]}
                                    onChange={() => {}}
                                    disabled
                                />
                            ) : task.projectId && projetosArea ? (
                                <DetailColorSelect
                                    label="Área"
                                    variant="category"
                                    value={projetosArea.id}
                                    options={[{ id: projetosArea.id, label: projetosArea.label, color: projetosArea.color }]}
                                    onChange={() => {}}
                                    disabled
                                />
                            ) : canEditFields ? (
                                <DetailColorSelect
                                    label="Área"
                                    variant="category"
                                    value={categorySelectValue}
                                    options={categoryOptions}
                                    onChange={(id) => onCategoryChange?.(task, id)}
                                    disabled={categoryBusy}
                                    placeholder="Escolher área"
                                />
                            ) : (
                                <DetailColorSelect
                                    label="Área"
                                    variant="category"
                                    value={task.categoryId ?? areaLabel}
                                    options={[
                                        {
                                            id: task.categoryId ?? areaLabel,
                                            label: areaLabel,
                                            color: accent
                                        }
                                    ]}
                                    onChange={() => {}}
                                    disabled
                                />
                            )}

                            {!isTripTask ? (
                                canEditFields ? (
                                    <DetailColorSelect
                                        label="Prioridade"
                                        variant="priority"
                                        value={priority}
                                        options={priorityOptions}
                                        onChange={(id) => onPriorityChange?.(task, id)}
                                        disabled={categoryBusy}
                                        placeholder="Prioridade"
                                    />
                                ) : (
                                    <DetailColorSelect
                                        label="Prioridade"
                                        variant="priority"
                                        value={priority}
                                        options={priorityOptions}
                                        onChange={() => {}}
                                        disabled
                                    />
                                )
                            ) : (
                                <div className="tarefas-detail__field tarefas-detail__field--spacer" aria-hidden />
                            )}

                            <ScheduleReadonlyCell
                                dueDateLabel={schedule.label}
                                isTripTask={isTripTask}
                                dueTimeStart={task.dueTimeStart}
                                dueTimeEnd={task.dueTimeEnd}
                                hasValue={schedule.hasValue}
                            />
                        </div>

                        {isGoogle && onAgendaKindChange ? (
                            <DetailColorSelect
                                label="Tipo na agenda"
                                variant="category"
                                value={task.agendaDisplay ?? 'google_event'}
                                options={GOOGLE_KIND_OPTIONS}
                                onChange={(id) => onAgendaKindChange(task, id as GoogleAgendaKind)}
                                disabled={categoryBusy}
                            />
                        ) : null}

                        {isTripTask && task.tripId ? (
                            <button
                                type="button"
                                className="tarefas-detail__trip-open"
                                onClick={() => navigate(`/viagens/${task.tripId}`)}
                            >
                                <MaterialIcon name="open_in_new" variant="app" opticalSize={15} />
                                Abrir viagem
                            </button>
                        ) : null}

                        {saveError ? (
                            <p className="tarefas-detail__error" role="alert">
                                {saveError}
                            </p>
                        ) : null}

                        <div className="tarefas-detail__desc-field">
                            <span className="tarefas-detail__desc-label">Descrição</span>
                            <div
                                className={`tarefas-detail__description tarefas-detail__description--view${
                                    !task.description?.trim() ? ' is-empty' : ''
                                }`}
                            >
                                {task.description?.trim()
                                    ? task.description.trim()
                                    : 'Sem descrição. Use Editar para acrescentar contexto e links.'}
                            </div>
                        </div>

                        {subtasks.length > 0 ? (
                            <section className="tarefas-detail__subtasks" aria-label="Subtarefas">
                                <header className="tarefas-detail__subtasks-head">
                                    <MaterialIcon name="checklist" variant="app" opticalSize={18} />
                                    <span>Subtarefas</span>
                                    <span className="tarefas-detail__subtasks-count">
                                        {subDone}/{subtasks.length}
                                    </span>
                                </header>
                                <div className="tarefas-detail__subtasks-progress" aria-hidden>
                                    <span style={{ width: `${subPct}%` }} />
                                </div>
                                <ul className="tarefas-detail__subtasks-list">
                                    {subtasks.map((st) => (
                                        <li
                                            key={st.id}
                                            className={`tarefas-detail__subtask-item${st.done ? ' is-done' : ''}`}
                                        >
                                            <span className="tarefas-detail__subtask-check" aria-hidden>
                                                <MaterialIcon
                                                    name={st.done ? 'check_circle' : 'radio_button_unchecked'}
                                                    variant="app"
                                                    opticalSize={20}
                                                    filled={st.done}
                                                />
                                            </span>
                                            <span className="tarefas-detail__subtask-title">{st.title}</span>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        ) : null}
                    </article>
                </DialogBody>
                <DialogFooter className="tarefas-detail-dialog__footer">
                    <div className="tarefas-detail-dialog__footer-main">
                        <button
                            type="button"
                            className="tarefas-detail__btn tarefas-detail__btn--ghost"
                            onClick={onClose}
                        >
                            Fechar
                        </button>
                        {!isGoogle ? (
                            <button
                                type="button"
                                className="tarefas-detail__btn tarefas-detail__btn--primary"
                                onClick={onEdit}
                            >
                                <MaterialIcon name="edit" variant="app" opticalSize={18} />
                                Editar
                            </button>
                        ) : null}
                    </div>
                </DialogFooter>
            </DialogPanel>
        </Dialog>
    );
}