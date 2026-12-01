import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import {
    isAgendaOnlyTaskCategory,
    lifeTaskCategoryKind,
    sortTarefasCategories
} from '../domain/fixedCategories';
import { tasksForLifeCategory } from '../domain/tarefasCategoryTasks';
import { sortTarefasForDisplay } from '../domain/tarefasTaskSort';
import type { LifeTask, LifeTaskCategory } from '../types';
import type { TarefaCategoryFilter } from '../hooks/useTarefasWorkspace';
import { TarefaBoardCard } from './TarefaBoardCard';

type Props = {
    lifeTasks: LifeTask[];
    tripChecklistTasks: LifeTask[];
    categories: LifeTaskCategory[];
    categoryFilter: TarefaCategoryFilter;
    onOpen: (id: string) => void;
    onToggleDone: (task: LifeTask) => void;
    toggleBusyId?: string | null;
    onCreateInColumn?: (categoryId: string) => void;
};

export function TarefasKanbanView({
    lifeTasks,
    tripChecklistTasks,
    categories,
    categoryFilter,
    onOpen,
    onToggleDone,
    toggleBusyId,
    onCreateInColumn
}: Props) {
    const boardCategories = sortTarefasCategories(categories).filter((c) => !isAgendaOnlyTaskCategory(c));
    const columns =
        categoryFilter === 'todas'
            ? boardCategories
            : boardCategories.filter((c) => c.id === categoryFilter);

    return (
        <div className="tarefas-board-scroll" tabIndex={0} aria-label="Quadro por área — role horizontal para ver todas as colunas">
            <div
                className="tarefas-board"
                style={{ '--tarefas-board-cols': Math.max(columns.length, 1) } as React.CSSProperties}
                role="list"
                aria-label="Tarefas por área"
            >
            {columns.map((cat) => {
                const colTasks = sortTarefasForDisplay(
                    tasksForLifeCategory(cat, lifeTasks, tripChecklistTasks)
                );
                const canAdd = Boolean(onCreateInColumn);
                return (
                    <article
                        key={cat.id}
                        className="tarefas-board__col"
                        role="listitem"
                        style={{ '--tarefas-col-accent': cat.color } as React.CSSProperties}
                    >
                        <header className="tarefas-board__head">
                            <h3>{cat.label}</h3>
                            <span className="tarefas-board__head-actions">
                                <span className="tarefas-board__count">{colTasks.length}</span>
                                {canAdd ? (
                                    <button
                                        type="button"
                                        className="tarefas-board__add"
                                        aria-label={`Nova tarefa em ${cat.label}`}
                                        onClick={() => onCreateInColumn?.(cat.id)}
                                    >
                                        <MaterialIcon name="add" variant="app" opticalSize={18} />
                                    </button>
                                ) : null}
                            </span>
                        </header>
                        <ul className="tarefas-board__cards">
                            {colTasks.length === 0 ? (
                                <li className="tarefas-board__col-empty" aria-hidden>
                                    Nenhuma tarefa
                                </li>
                            ) : null}
                            {colTasks.map((task) => (
                                <TarefaBoardCard
                                    key={task.id}
                                    task={task}
                                    categories={categories}
                                    onOpen={onOpen}
                                    onToggleDone={onToggleDone}
                                    toggleBusy={toggleBusyId === task.id}
                                />
                            ))}
                        </ul>
                    </article>
                );
            })}
            </div>
        </div>
    );
}