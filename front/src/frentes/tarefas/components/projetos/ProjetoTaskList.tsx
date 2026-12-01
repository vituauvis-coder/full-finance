import { useCallback, useState } from 'react';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { updateLifeTask } from '../../api/tasks';
import { formatTarefaDueChip } from '../../domain/tarefasHome';
import { toggleTaskDone } from '../../domain/toggleTaskDone';
import { normalizeTaskStatus } from '../../domain/taskStatuses';
import type { LifeTask, TarefaSubtask } from '../../types';

type Props = {
    tasks: LifeTask[];
    onOpen: (id: string) => void;
    onCreate: () => void;
    onSaved?: () => Promise<void>;
};

export function ProjetoTaskList({ tasks, onOpen, onCreate, onSaved }: Props) {
    const sorted = [...tasks].sort((a, b) => {
        const ad = normalizeTaskStatus(a.status) === 'feita' ? 1 : 0;
        const bd = normalizeTaskStatus(b.status) === 'feita' ? 1 : 0;
        if (ad !== bd) return ad - bd;
        const da = a.dueDate ? String(a.dueDate) : '9999';
        const db = b.dueDate ? String(b.dueDate) : '9999';
        if (da !== db) return da.localeCompare(db);
        return a.title.localeCompare(b.title, 'pt-BR');
    });

    return (
        <section className="projeto-task-list" aria-labelledby="projeto-task-list-title">
            <header className="projeto-task-list__head">
                <h3 id="projeto-task-list-title">
                    Tarefas
                    <span className="projeto-task-list__count">{tasks.length}</span>
                </h3>
                <button type="button" className="projeto-task-list__add" onClick={onCreate}>
                    <MaterialIcon name="add" variant="app" opticalSize={18} />
                    Nova tarefa
                </button>
            </header>

            {sorted.length === 0 ? (
                <p className="projeto-task-list__empty">Nenhuma tarefa ainda. Crie a primeira acima.</p>
            ) : (
                <ul className="projeto-task-list__items" role="list">
                    {sorted.map((task) => (
                        <ProjetoTaskListRow key={task.id} task={task} onOpen={() => onOpen(task.id)} onSaved={onSaved} />
                    ))}
                </ul>
            )}
        </section>
    );
}

function ProjetoTaskListRow({
    task,
    onOpen,
    onSaved
}: {
    task: LifeTask;
    onOpen: () => void;
    onSaved?: () => Promise<void>;
}) {
    const [busyId, setBusyId] = useState<string | null>(null);
    const due = formatTarefaDueChip(task);
    const statusKey = normalizeTaskStatus(task.status);
    const isDone = statusKey === 'feita';
    const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
    const subDone = task.subtasksDone ?? subtasks.filter((s) => s.done).length;
    const subTotal = task.subtasksTotal ?? subtasks.length;
    const subPct = subTotal ? Math.round((subDone / subTotal) * 100) : 0;

    const toggleDone = useCallback(async () => {
        setBusyId(`task-${task.id}`);
        try {
            await toggleTaskDone(task);
            await onSaved?.();
        } finally {
            setBusyId(null);
        }
    }, [onSaved, task]);

    const toggleSubtask = useCallback(
        async (subId: string) => {
            const next: TarefaSubtask[] = subtasks.map((s) =>
                s.id === subId ? { ...s, done: !s.done } : s
            );
            setBusyId(subId);
            try {
                await updateLifeTask(task.id, { subtasks: next });
                await onSaved?.();
            } finally {
                setBusyId(null);
            }
        },
        [onSaved, subtasks, task.id]
    );

    return (
        <li className="projeto-task-list__bundle">
            <div className="projeto-task-list__row">
                <button
                    type="button"
                    className={`projeto-task-list__check${isDone ? ' is-done' : ''}`}
                    disabled={busyId === `task-${task.id}`}
                    aria-label={isDone ? `Reabrir «${task.title}»` : `Concluir «${task.title}»`}
                    onClick={() => void toggleDone()}
                >
                    <MaterialIcon
                        name={isDone ? 'check_circle' : 'radio_button_unchecked'}
                        variant="app"
                        opticalSize={15}
                        filled={isDone}
                    />
                </button>
                <button type="button" className="projeto-task-list__body" onClick={onOpen}>
                    <span className={`projeto-task-list__title${isDone ? ' is-done' : ''}`}>{task.title}</span>
                    {(due || subTotal > 0) && (
                        <span className="projeto-task-list__meta">
                            {due ? (
                                <span className="projeto-task-list__due">
                                    <MaterialIcon name="event" variant="app" opticalSize={14} />
                                    {due}
                                </span>
                            ) : null}
                            {subTotal > 0 ? (
                                <span className="projeto-task-list__subs-inline" title={`${subDone} de ${subTotal} subtarefas`}>
                                    <MaterialIcon name="checklist" variant="app" opticalSize={14} />
                                    {subDone}/{subTotal}
                                    <span className="projeto-task-list__subs-bar" aria-hidden>
                                        <span style={{ width: `${subPct}%` }} />
                                    </span>
                                </span>
                            ) : null}
                        </span>
                    )}
                </button>
            </div>
            {subtasks.length > 0 ? (
                <ul className="projeto-task-list__subtasks" aria-label={`Subtarefas de ${task.title}`}>
                    {subtasks.map((st) => (
                        <li key={st.id} className={`projeto-task-list__subtask${st.done ? ' is-done' : ''}`}>
                            <button
                                type="button"
                                className="projeto-task-list__subtask-check"
                                disabled={busyId === st.id}
                                aria-label={st.done ? `Reabrir «${st.title}»` : `Concluir «${st.title}»`}
                                onClick={() => void toggleSubtask(st.id)}
                            >
                                <MaterialIcon
                                    name={st.done ? 'check_circle' : 'radio_button_unchecked'}
                                    variant="app"
                                    opticalSize={14}
                                    filled={st.done}
                                />
                            </button>
                            <span className="projeto-task-list__subtask-title">{st.title}</span>
                        </li>
                    ))}
                </ul>
            ) : null}
        </li>
    );
}