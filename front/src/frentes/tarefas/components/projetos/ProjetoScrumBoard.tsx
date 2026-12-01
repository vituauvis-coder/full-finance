import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { FormSelect } from '../../../../components/ui/form';
import { formatTarefaDueChip } from '../../domain/tarefasHome';
import { normalizeTaskPriority, TASK_PRIORITIES } from '../../domain/taskPriority';
import {
    PROJECT_BOARD_COLUMNS,
    PROJECT_BOARD_ORDER,
    normalizeProjectBoardStatus
} from '../../domain/projectBoard';
import type { LifeTask, LifeTaskCategory, ProjectBoardStatus } from '../../types';

type Props = {
    tasks: LifeTask[];
    categories: LifeTaskCategory[];
    onOpenTask: (id: string) => void;
    onAddInColumn: (column: ProjectBoardStatus) => void;
    onMoveTask: (taskId: string, column: ProjectBoardStatus) => void;
};

export function ProjetoScrumBoard({ tasks, categories, onOpenTask, onAddInColumn, onMoveTask }: Props) {
    return (
        <div className="tarefas-projeto-board" role="list" aria-label="Quadro do projeto">
            {PROJECT_BOARD_ORDER.map((col) => {
                const meta = PROJECT_BOARD_COLUMNS[col];
                const colTasks = tasks.filter((t) => normalizeProjectBoardStatus(t.projectBoardStatus) === col);
                return (
                    <article key={col} className="tarefas-projeto-board__col" data-col={col} role="listitem">
                        <header className="tarefas-projeto-board__head">
                            <h3>{meta.label}</h3>
                            <span className="tarefas-projeto-board__count">{colTasks.length}</span>
                            <button
                                type="button"
                                className="tarefas-projeto-board__add"
                                aria-label={`Nova tarefa em ${meta.label}`}
                                onClick={() => onAddInColumn(col)}
                            >
                                <MaterialIcon name="add" variant="app" opticalSize={18} />
                            </button>
                        </header>
                        <ul className="tarefas-projeto-board__cards">
                            {colTasks.map((task) => {
                                const due = formatTarefaDueChip(task);
                                const priorityKey = normalizeTaskPriority(task.priority);
                                const priority = TASK_PRIORITIES[priorityKey];
                                const accent =
                                    categories.find((c) => c.id === task.categoryId)?.color ?? 'var(--tarefas-accent)';
                                return (
                                    <li key={task.id}>
                                        <div
                                            className="tarefas-projeto-board__card"
                                            style={{ '--tarefas-projeto-card-accent': accent } as React.CSSProperties}
                                        >
                                            <button type="button" className="tarefas-projeto-board__card-open" onClick={() => onOpenTask(task.id)}>
                                                {due ? (
                                                    <span className="tarefas-projeto-board__card-due">{due}</span>
                                                ) : null}
                                                <span className="tarefas-projeto-board__card-title">{task.title}</span>
                                                <span className="tarefas-projeto-board__card-foot">
                                                    {priorityKey !== 'nenhuma' ? (
                                                        <span
                                                            className={`tarefas-projeto-board__prio tarefas-projeto-board__prio--${priorityKey}`}
                                                        >
                                                            {priority.label}
                                                        </span>
                                                    ) : (
                                                        <span />
                                                    )}
                                                    <MaterialIcon name="schedule" variant="app" opticalSize={16} />
                                                </span>
                                            </button>
                                            <label className="tarefas-projeto-board__move">
                                                <span className="sr-only">Mover coluna</span>
                                                <FormSelect
                                                    value={normalizeProjectBoardStatus(task.projectBoardStatus)}
                                                    onChange={(e) => onMoveTask(task.id, e.target.value as ProjectBoardStatus)}
                                                    aria-label="Mover para coluna"
                                                >
                                                    {PROJECT_BOARD_ORDER.map((k) => (
                                                        <option key={k} value={k}>
                                                            {PROJECT_BOARD_COLUMNS[k].label}
                                                        </option>
                                                    ))}
                                                </FormSelect>
                                            </label>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </article>
                );
            })}
        </div>
    );
}