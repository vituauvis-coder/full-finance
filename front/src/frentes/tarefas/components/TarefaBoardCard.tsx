import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { formatTarefaDueChip, taskCategoryColor } from '../domain/tarefasHome';
import { normalizeTaskPriority, TASK_PRIORITIES } from '../domain/taskPriority';
import { normalizeTaskStatus } from '../domain/taskStatuses';
import type { LifeTask, LifeTaskCategory } from '../types';

type Props = {
    task: LifeTask;
    categories: LifeTaskCategory[];
    onOpen: (id: string) => void;
    onToggleDone: (task: LifeTask) => void;
    toggleBusy?: boolean;
};

export function TarefaBoardCard({ task, categories, onOpen, onToggleDone, toggleBusy }: Props) {
    const accent = taskCategoryColor(task, categories);
    const due = formatTarefaDueChip(task);
    const statusKey = normalizeTaskStatus(task.status);
    const isDone = statusKey === 'feita';
    const priorityKey = normalizeTaskPriority(task.priority);
    const priority = TASK_PRIORITIES[priorityKey];
    const subDone = task.subtasksDone ?? 0;
    const subTotal = task.subtasksTotal ?? 0;
    const subPct = subTotal ? Math.round((subDone / subTotal) * 100) : 0;

    return (
        <li>
            <article
                className={`tarefas-board__card${isDone ? ' tarefas-board__card--done' : ''}`}
                style={{ '--tarefas-card-accent': accent } as React.CSSProperties}
            >
                <span className="tarefas-board__card-accent" aria-hidden="true" />
                <button
                    type="button"
                    className={`tarefas-board__card-check${isDone ? ' is-done' : ''}`}
                    disabled={toggleBusy}
                    aria-label={isDone ? `Marcar «${task.title}» como pendente` : `Concluir «${task.title}»`}
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggleDone(task);
                    }}
                >
                    <span className="tarefas-board__check-glyph" aria-hidden="true">
                        {isDone ? (
                            <MaterialIcon name="check" variant="app" opticalSize={20} weight={650} filled />
                        ) : null}
                    </span>
                </button>
                <button type="button" className="tarefas-board__card-body" onClick={() => onOpen(task.id)}>
                    <span className="tarefas-board__card-title">{task.title}</span>
                    <span className="tarefas-board__card-meta">
                        {priorityKey !== 'nenhuma' ? (
                            <span
                                className={`tarefas-board__card-priority tarefas-board__card-priority--${priorityKey}`}
                                title={priority.label}
                                aria-hidden
                            >
                                <MaterialIcon name="flag" variant="app" opticalSize={14} filled={priorityKey === 'alta'} />
                            </span>
                        ) : null}
                        {due ? (
                            <span className="tarefas-board__card-due">
                                <MaterialIcon name="event" variant="app" opticalSize={14} />
                                {due}
                            </span>
                        ) : null}
                        {subTotal > 0 ? (
                            <span className="tarefas-board__card-subtasks" title={`${subDone} de ${subTotal} subtarefas`}>
                                <MaterialIcon name="checklist" variant="app" opticalSize={14} />
                                {subDone}/{subTotal}
                                <span className="tarefas-board__card-subtasks-bar" aria-hidden="true">
                                    <span style={{ width: `${subPct}%` }} />
                                </span>
                            </span>
                        ) : null}
                    </span>
                </button>
            </article>
        </li>
    );
}