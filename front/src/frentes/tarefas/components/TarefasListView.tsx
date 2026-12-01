import type { CSSProperties } from 'react';
import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { formatTarefaDueChip, taskCategoryColor } from '../domain/tarefasHome';
import { sortTarefasForDisplay } from '../domain/tarefasTaskSort';
import { normalizeTaskStatus } from '../domain/taskStatuses';
import type { LifeTask, LifeTaskCategory } from '../types';

type Props = {
    tasks: LifeTask[];
    categories: LifeTaskCategory[];
    onOpen: (id: string) => void;
    onToggleDone: (task: LifeTask) => void;
    toggleBusyId?: string | null;
};

export function TarefasListView({ tasks, categories, onOpen, onToggleDone, toggleBusyId }: Props) {
    const ordered = sortTarefasForDisplay(tasks);

    if (!ordered.length) {
        return (
            <div className="tarefas-list-shell tarefas-list-shell--empty">
                <p className="tarefas-list__empty">Nenhuma tarefa neste filtro.</p>
            </div>
        );
    }

    return (
        <div className="tarefas-list-shell">
            <ul className="tarefas-list" role="list">
            {ordered.map((task) => {
                const color = taskCategoryColor(task, categories);
                const label = task.categoryLabel ?? 'Área';
                const due = formatTarefaDueChip(task);
                const isDone = normalizeTaskStatus(task.status) === 'feita';
                const busy = toggleBusyId === task.id;
                return (
                    <li
                        key={task.id}
                        className={`tarefas-list__item${isDone ? ' tarefas-list__item--done' : ''}`}
                        style={{ '--tarefas-list-cat': color } as CSSProperties}
                    >
                        <button
                            type="button"
                            className={`tarefas-list__check${isDone ? ' is-done' : ''}`}
                            disabled={busy}
                            aria-label={isDone ? `Marcar «${task.title}» como pendente` : `Concluir «${task.title}»`}
                            onClick={() => onToggleDone(task)}
                        >
                            <MaterialIcon
                                name={isDone ? 'check_circle' : 'radio_button_unchecked'}
                                variant="app"
                                opticalSize={15}
                                filled={isDone}
                            />
                        </button>
                        <button
                            type="button"
                            className="tarefas-list__row"
                            onClick={() => onOpen(task.id)}
                        >
                            <span className={`tarefas-list__title${isDone ? ' is-done' : ''}`}>{task.title}</span>
                            <span className="tarefas-list__pill" style={{ color }}>
                                {label}
                            </span>
                            {due ? (
                                <span className="tarefas-list__due">
                                    <MaterialIcon name="event" variant="app" opticalSize={14} />
                                    {due}
                                </span>
                            ) : null}
                        </button>
                    </li>
                );
            })}
            </ul>
        </div>
    );
}