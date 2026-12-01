import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { DatePicker, DateRangePicker } from '../../../components/ui/date-picker';
import { scheduleDatesForApi, schedulePickerFromTask } from '../domain/taskScheduleDates';
import { Dialog, DialogBody, DialogFooter, DialogPanel } from '../../../components/ui/dialog';
import { useConfirm } from '../../../components/ui/confirm';
import { useFinanceData } from '../../../app/FinanceDataProvider';
import { createLifeTask, deleteLifeTask, updateLifeTask } from '../api/tasks';
import { normalizeTaskPriority } from '../domain/taskPriority';
import { TASK_STATUSES, TASK_STATUS_KEYS, normalizeTaskStatus } from '../domain/taskStatuses';
import { findCategoryByKind, isFixedLifeTaskCategory, lifeTaskCategoryKind } from '../domain/fixedCategories';
import { isTripChecklistTaskId } from '../domain/tripChecklistTasks';
import {
    createTripChecklistItem,
    deleteTripChecklistItem,
    updateTripChecklistFromLifeTask
} from '../api/tripChecklistTask';
import type { Trip } from '../../viagens/types';
import {
    normalizeTaskRecurrenceRule,
    serializeTaskRecurrenceRule,
    type TaskRecurrenceRule
} from '../domain/taskRecurrence';
import type { LifeTask, LifeTaskCategory, TarefaPriority, TarefaStatus, TarefaSubtask } from '../types';
import type { TarefaCreateDefaults } from '../hooks/useTarefasModals';
import { DetailColorSelect } from './DetailColorSelect';
import { TarefasDetailDialogHeader } from './TarefasDetailDialogHeader';
import { buildTaskCategoryOptions, buildTaskPriorityOptions } from './taskDetailFormHelpers';

type Props = {
    open: boolean;
    task: LifeTask | null;
    categories: LifeTaskCategory[];
    trips?: Trip[];
    createDefaults?: TarefaCreateDefaults | null;
    onClose: () => void;
    onSaved: () => Promise<void>;
};

function isViagensCategoryId(categoryId: string, categories: LifeTaskCategory[], viagensId?: string) {
    if (viagensId && categoryId === viagensId) return true;
    const cat = categories.find((c) => c.id === categoryId);
    return cat ? lifeTaskCategoryKind(cat) === 'viagens' : false;
}

function newSubtaskId() {
    return `st-${Math.random().toString(36).slice(2, 9)}`;
}

export function TaskDetailModal({ open, task, categories, trips = [], createDefaults, onClose, onSaved }: Props) {
    const navigate = useNavigate();
    const { confirm } = useConfirm();
    const { patchUserLifeTask } = useFinanceData();
    const isTripTask = Boolean(task && isTripChecklistTaskId(task.id));
    const viagensArea = findCategoryByKind(categories, 'viagens');
    const projetosArea = findCategoryByKind(categories, 'projetos');
    const linkedProjectId = task?.projectId ?? createDefaults?.projectId;
    const isProjectLinked = Boolean(linkedProjectId);
    const [title, setTitle] = useState('');
    const [status, setStatus] = useState<TarefaStatus>('a_fazer');
    const [categoryId, setCategoryId] = useState('');
    const [priority, setPriority] = useState<TarefaPriority>('nenhuma');
    const [description, setDescription] = useState('');
    const [startDate, setStartDate] = useState('');
    const [dueDate, setDueDate] = useState('');
    const [dueTimeStart, setDueTimeStart] = useState('');
    const [dueTimeEnd, setDueTimeEnd] = useState('');
    const [recurrence, setRecurrence] = useState<TaskRecurrenceRule | null>(null);
    const [subtasks, setSubtasks] = useState<TarefaSubtask[]>([]);
    const [quickSubtask, setQuickSubtask] = useState('');
    const [tripId, setTripId] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const creatingForViagens =
        !task && viagensArea ? isViagensCategoryId(categoryId, categories, viagensArea.id) : false;

    const categoryOptions = useMemo(() => buildTaskCategoryOptions(categories), [categories]);
    const priorityOptions = useMemo(() => buildTaskPriorityOptions(), []);

    const dialogTitle = task ? 'Editar tarefa' : 'Nova tarefa';
    const formHydrateKeyRef = useRef<string | null>(null);

    useEffect(() => {
        if (!open) {
            formHydrateKeyRef.current = null;
            return;
        }
        const hydrateKey = task ? `edit:${task.id}` : 'create';
        if (formHydrateKeyRef.current === hydrateKey) return;
        formHydrateKeyRef.current = hydrateKey;
        setError(null);
        if (task) {
            setTitle(task.title);
            setStatus(normalizeTaskStatus(task.status) as TarefaStatus);
            const projetosId = findCategoryByKind(categories, 'projetos')?.id;
            setCategoryId(
                task.categoryId ??
                    (task.projectId ? projetosId : undefined) ??
                    categories.find((c) => !isFixedLifeTaskCategory(c))?.id ??
                    categories[0]?.id ??
                    ''
            );
            setPriority(normalizeTaskPriority(task.priority) as TarefaPriority);
            setDescription(task.description ?? '');
            const { from, to } = schedulePickerFromTask(task.startDate, task.dueDate);
            setStartDate(from);
            setDueDate(to);
            setDueTimeStart(task.dueTimeStart ?? '');
            setDueTimeEnd(task.dueTimeEnd ?? '');
            setRecurrence(normalizeTaskRecurrenceRule(task.recurrenceRule));
            setSubtasks(Array.isArray(task.subtasks) ? task.subtasks : []);
            setTripId(task.tripId ?? '');
        } else {
            setTitle('');
            setStatus('a_fazer');
            setCategoryId(
                createDefaults?.categoryId ??
                    categories.find((c) => !isFixedLifeTaskCategory(c))?.id ??
                    categories[0]?.id ??
                    ''
            );
            setTripId(createDefaults?.tripId ?? trips[0]?.id ?? '');
            setPriority('nenhuma');
            setDescription('');
            setStartDate('');
            setDueDate(createDefaults?.dueDate ?? '');
            setDueTimeStart(createDefaults?.dueTimeStart ?? '');
            setDueTimeEnd(createDefaults?.dueTimeEnd ?? '');
            setRecurrence(null);
            setSubtasks([]);
        }
        setQuickSubtask('');
        // eslint-disable-next-line react-hooks/exhaustive-deps -- categories/trips lidos só na abertura da sessão
    }, [open, task?.id, createDefaults?.categoryId, createDefaults?.dueDate, createDefaults?.projectId, createDefaults?.tripId]);

    async function onSubmit(e: FormEvent) {
        e.preventDefault();
        const trimmed = title.trim();
        if (!trimmed) {
            setError('Dê um título à tarefa.');
            return;
        }
        const effectiveCategoryId = categoryId || (isProjectLinked && projetosArea ? projetosArea.id : '');
        if (!effectiveCategoryId && !isTripTask) {
            setError('Escolha uma área para a tarefa.');
            return;
        }
        if (recurrence && !dueDate && !startDate) {
            setError('Defina uma data no calendário para usar repetição.');
            return;
        }
        if (recurrence?.preset === 'custom' && recurrence.anchor === 'specific' && !recurrence.specificDates.length) {
            setError('Marque pelo menos uma data em Personalizado → Por datas específicas.');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            if (isTripTask && task) {
                await updateTripChecklistFromLifeTask(task.id, {
                    title: trimmed,
                    done: status === 'feita',
                    dueDate: dueDate || null,
                    description: description.trim(),
                    subtasks
                });
                await onSaved();
                onClose();
                return;
            }
            if (creatingForViagens && viagensArea) {
                if (!tripId) {
                    setError(trips.length ? 'Escolha a viagem para este item do checklist.' : 'Cadastre uma viagem antes de criar tarefas nesta área.');
                    setBusy(false);
                    return;
                }
                await createTripChecklistItem(tripId, {
                    title: trimmed,
                    done: status === 'feita',
                    dueDate: dueDate || null,
                    description: description.trim(),
                    subtasks
                });
                await onSaved();
                onClose();
                return;
            }
            const scheduled = scheduleDatesForApi(startDate, dueDate);
            const body = {
                title: trimmed,
                status,
                categoryId: effectiveCategoryId,
                priority,
                description,
                startDate: scheduled.startDate,
                dueDate: scheduled.dueDate,
                dueTimeStart: dueTimeStart || null,
                dueTimeEnd: dueTimeEnd || null,
                recurrenceRule: serializeTaskRecurrenceRule(recurrence),
                subtasks,
                ...(task?.projectId || createDefaults?.projectId
                    ? {
                          projectId: task?.projectId ?? createDefaults?.projectId,
                          projectBoardStatus:
                              task?.projectBoardStatus ?? createDefaults?.projectBoardStatus ?? 'backlog'
                      }
                    : {})
            };
            const saved = task ? await updateLifeTask(task.id, body) : await createLifeTask(body);
            patchUserLifeTask(saved);
            onClose();
            void onSaved();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao salvar');
        } finally {
            setBusy(false);
        }
    }

    async function onDelete() {
        if (!task) return;
        const ok = await confirm({
            title: 'Excluir tarefa',
            message: `Remover «${task.title}»?`,
            confirmLabel: 'Excluir',
            tone: 'danger'
        });
        if (!ok) return;
        setBusy(true);
        try {
            if (isTripTask) {
                await deleteTripChecklistItem(task.id);
            } else {
                await deleteLifeTask(task.id);
            }
            await onSaved();
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao excluir');
        } finally {
            setBusy(false);
        }
    }

    const persistSubtasks = useCallback(
        async (next: TarefaSubtask[]) => {
            if (!task) return;
            try {
                if (isTripTask) {
                    await updateTripChecklistFromLifeTask(task.id, { subtasks: next });
                } else {
                    await updateLifeTask(task.id, { subtasks: next });
                }
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Erro ao salvar subtarefas');
            }
        },
        [task, isTripTask]
    );

    function addSubtask() {
        const t = quickSubtask.trim();
        if (!t) return;
        setSubtasks((prev) => {
            const next = [...prev, { id: newSubtaskId(), title: t, done: false }];
            if (task) void persistSubtasks(next);
            return next;
        });
        setQuickSubtask('');
    }

    function toggleSubtask(id: string) {
        setSubtasks((prev) => {
            const next = prev.map((s) => (s.id === id ? { ...s, done: !s.done } : s));
            if (task) void persistSubtasks(next);
            return next;
        });
    }

    if (!open) return null;

    return (
        <Dialog open={open} onClose={onClose} id="tarefas-detail-dialog">
            <DialogPanel size="lg" className="tarefas-detail-dialog">
                <TarefasDetailDialogHeader
                    title={dialogTitle}
                    onDelete={task ? () => { void onDelete(); } : undefined}
                    deleteDisabled={busy}
                />
                <DialogBody>
                    <form className="tarefas-detail" id="tarefas-detail-form" onSubmit={(e) => void onSubmit(e)}>
                        <div className="tarefas-detail__status-row" role="tablist" aria-label="Status">
                            {TASK_STATUS_KEYS.map((key) => (
                                <button
                                    key={key}
                                    type="button"
                                    role="tab"
                                    aria-selected={status === key}
                                    className={`tarefas-detail__status${status === key ? ' is-active' : ''}`}
                                    onClick={() => setStatus(key as TarefaStatus)}
                                >
                                    {TASK_STATUSES[key].label}
                                </button>
                            ))}
                        </div>

                        <input
                            className="tarefas-detail__title"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="Nome da tarefa"
                            aria-label="Título"
                        />

                        {creatingForViagens ? (
                            <div className="tarefas-detail__meta-panel tarefas-detail__meta-panel--trip">
                                <span className="tarefas-detail__meta-kicker">
                                    <MaterialIcon name="flight" variant="app" opticalSize={15} />
                                    Viagem
                                </span>
                                {trips.length ? (
                                    <select
                                        className="tarefas-detail__trip-select"
                                        value={tripId}
                                        onChange={(e) => setTripId(e.target.value)}
                                        aria-label="Viagem do checklist"
                                    >
                                        {trips.map((t) => (
                                            <option key={t.id} value={t.id}>
                                                {t.title?.trim() || 'Viagem'}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <p className="tarefas-detail__trip-empty">
                                        Nenhuma viagem cadastrada. Crie uma em Viagens e volte aqui.
                                    </p>
                                )}
                            </div>
                        ) : null}

                        <div className="tarefas-detail__meta-row">
                            {isTripTask && viagensArea ? (
                                <DetailColorSelect
                                    label="Área"
                                    variant="category"
                                    value={viagensArea.id}
                                    options={[
                                        {
                                            id: viagensArea.id,
                                            label: task?.categoryLabel ?? viagensArea.label,
                                            color: viagensArea.color
                                        }
                                    ]}
                                    onChange={() => {}}
                                    disabled
                                />
                            ) : isProjectLinked && projetosArea ? (
                                <DetailColorSelect
                                    label="Área"
                                    variant="category"
                                    value={projetosArea.id}
                                    options={[{ id: projetosArea.id, label: projetosArea.label, color: projetosArea.color }]}
                                    onChange={() => {}}
                                    disabled
                                />
                            ) : (
                                <DetailColorSelect
                                    label="Área"
                                    variant="category"
                                    value={categoryId}
                                    options={categoryOptions}
                                    onChange={setCategoryId}
                                    placeholder="Escolher área"
                                />
                            )}

                            {!isTripTask ? (
                                <DetailColorSelect
                                    label="Prioridade"
                                    variant="priority"
                                    value={priority}
                                    options={priorityOptions}
                                    onChange={(id) => setPriority(id as TarefaPriority)}
                                    placeholder="Prioridade"
                                />
                            ) : (
                                <div className="tarefas-detail__field tarefas-detail__field--spacer" aria-hidden />
                            )}

                            <div
                                className={`tarefas-detail__field tarefas-detail__field--schedule${
                                    startDate || dueDate || dueTimeStart || recurrence ? ' has-value' : ''
                                }`}
                            >
                                <span className="tarefas-detail__meta-kicker">Data e horário</span>
                                <div className="tarefas-detail__schedule-fields">
                                    {isTripTask ? (
                                        <DatePicker
                                            value={dueDate}
                                            onChange={(d) => {
                                                setDueDate(d);
                                                if (!d) {
                                                    setDueTimeStart('');
                                                    setDueTimeEnd('');
                                                }
                                            }}
                                            placeholder="Sem data"
                                            className="tarefas-detail__date-picker"
                                            aria-label="Data da tarefa"
                                            labelFormat="compact"
                                        />
                                    ) : (
                                        <DateRangePicker
                                            from={startDate}
                                            to={dueDate}
                                            onChange={(from, to) => {
                                                setStartDate(from);
                                                setDueDate(to);
                                                if (!from && !to) {
                                                    setDueTimeStart('');
                                                    setDueTimeEnd('');
                                                    setRecurrence(null);
                                                }
                                            }}
                                            placeholder="Data"
                                            className="tarefas-detail__date-picker"
                                            aria-label="Data, período, horário e repetição"
                                            labelFormat="compact"
                                            showTime
                                            timeStart={dueTimeStart}
                                            timeEnd={dueTimeEnd}
                                            onTimeStartChange={setDueTimeStart}
                                            onTimeEndChange={setDueTimeEnd}
                                            showRecurrence
                                            recurrence={recurrence}
                                            onRecurrenceChange={setRecurrence}
                                        />
                                    )}
                                </div>
                            </div>
                        </div>

                        {isTripTask && task?.tripId ? (
                            <button
                                type="button"
                                className="tarefas-detail__trip-open"
                                onClick={() => navigate(`/viagens/${task.tripId}`)}
                            >
                                <MaterialIcon name="open_in_new" variant="app" opticalSize={15} />
                                Abrir viagem
                            </button>
                        ) : null}

                        <label className="tarefas-detail__desc-field">
                            <span className="tarefas-detail__desc-label">Descrição</span>
                            <textarea
                                className="tarefas-detail__description"
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Detalhes, links, contexto…"
                                rows={3}
                            />
                        </label>

                        <section className="tarefas-detail__subtasks" aria-label="Subtarefas">
                            <header className="tarefas-detail__subtasks-head">
                                <MaterialIcon name="checklist" variant="app" opticalSize={18} />
                                <span>Subtarefas</span>
                                {subtasks.length > 0 ? (
                                    <span className="tarefas-detail__subtasks-count">
                                        {subtasks.filter((s) => s.done).length}/{subtasks.length}
                                    </span>
                                ) : null}
                            </header>
                            {subtasks.length > 0 ? (
                                <div className="tarefas-detail__subtasks-progress" aria-hidden>
                                    <span
                                        style={{
                                            width: `${Math.round(
                                                (subtasks.filter((s) => s.done).length / subtasks.length) * 100
                                            )}%`
                                        }}
                                    />
                                </div>
                            ) : null}
                            <ul className="tarefas-detail__subtasks-list">
                                {subtasks.map((st) => (
                                    <li
                                        key={st.id}
                                        className={`tarefas-detail__subtask-item${st.done ? ' is-done' : ''}`}
                                    >
                                        <button
                                            type="button"
                                            className="tarefas-detail__subtask-check"
                                            aria-label={
                                                st.done
                                                    ? `Marcar «${st.title}» como pendente`
                                                    : `Concluir «${st.title}»`
                                            }
                                            onClick={() => toggleSubtask(st.id)}
                                        >
                                            <MaterialIcon
                                                name={st.done ? 'check_circle' : 'radio_button_unchecked'}
                                                variant="app"
                                                opticalSize={20}
                                                filled={st.done}
                                            />
                                        </button>
                                        <span className="tarefas-detail__subtask-title">{st.title}</span>
                                    </li>
                                ))}
                            </ul>
                            <div className="tarefas-detail__subtask-add">
                                <input
                                    type="text"
                                    value={quickSubtask}
                                    autoComplete="off"
                                    onChange={(e) => setQuickSubtask(e.target.value)}
                                    placeholder="Nova subtarefa…"
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            addSubtask();
                                        }
                                    }}
                                />
                                <button
                                    type="button"
                                    className="tarefas-detail__subtask-add-btn"
                                    onClick={addSubtask}
                                    aria-label="Adicionar subtarefa"
                                >
                                    <MaterialIcon name="add" variant="app" opticalSize={20} />
                                </button>
                            </div>
                        </section>

                        {error ? (
                            <p className="tarefas-detail__error" role="alert">
                                {error}
                            </p>
                        ) : null}
                    </form>
                </DialogBody>
                <DialogFooter className="tarefas-detail-dialog__footer">
                    <div className="tarefas-detail-dialog__footer-main">
                        <button
                            type="button"
                            className="tarefas-detail__btn tarefas-detail__btn--ghost"
                            onClick={onClose}
                            disabled={busy}
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            form="tarefas-detail-form"
                            className="tarefas-detail__btn tarefas-detail__btn--primary"
                            disabled={busy}
                        >
                            {task ? 'Salvar' : 'Criar tarefa'}
                        </button>
                    </div>
                </DialogFooter>
            </DialogPanel>
        </Dialog>
    );
}