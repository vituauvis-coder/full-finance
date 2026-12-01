import { useCallback } from 'react';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import {
    PROJECT_BOARD_COLUMNS,
    PROJECT_BOARD_ORDER,
    normalizeProjectBoardStatus,
    projectBoardAccent
} from '../../domain/projectBoard';
import type { LifeProject, ProjectBoardStatus } from '../../types';
import { useProjetoKanbanDrag } from '../../hooks/useProjetoKanbanDrag';
import { ProjetoKanbanProjectCard } from './ProjetoKanbanProjectCard';

type Props = {
    projects: LifeProject[];
    createBusy?: boolean;
    onOpenProject: (id: string) => void;
    onCreateInColumn: (column: ProjectBoardStatus) => void;
    onMoveProject: (projectId: string, column: ProjectBoardStatus) => void | Promise<void>;
};

export function ProjetoKanbanBoard({
    projects,
    createBusy,
    onOpenProject,
    onCreateInColumn,
    onMoveProject
}: Props) {
    const pipeline = PROJECT_BOARD_ORDER.filter((c) => c !== 'archived');

    const moveProject = useCallback(
        (projectId: string, column: ProjectBoardStatus) => {
            void onMoveProject(projectId, column);
        },
        [onMoveProject]
    );

    const drag = useProjetoKanbanDrag({ onOpenProject, onMoveProject: moveProject });

    return (
        <>
            {drag.DragGhost}
            <div className="tarefas-projeto-board tarefas-projeto-board--projects" role="list" aria-label="Projetos">
                {pipeline.map((col) => {
                    const meta = PROJECT_BOARD_COLUMNS[col];
                    const colAccent = projectBoardAccent(col);
                    const colProjects = projects.filter((p) => {
                        if (drag.draggingId === p.id) return false;
                        return normalizeProjectBoardStatus(p.boardStatus ?? 'backlog') === col;
                    });
                    return (
                        <article
                            key={col}
                            className={`tarefas-projeto-board__col${
                                drag.hoverColumn === col && drag.draggingId ? ' is-drop-target' : ''
                            }`}
                            data-col={col}
                            role="listitem"
                            style={{ '--tarefas-projeto-col-accent': colAccent } as React.CSSProperties}
                        >
                            <header className="tarefas-projeto-board__head">
                                <h3>{meta.label}</h3>
                                <span className="tarefas-projeto-board__count">{colProjects.length}</span>
                                <button
                                    type="button"
                                    className="tarefas-projeto-board__add"
                                    aria-label={`Novo projeto em ${meta.label}`}
                                    disabled={createBusy}
                                    onClick={() => onCreateInColumn(col)}
                                >
                                    <MaterialIcon name="add" variant="app" opticalSize={18} />
                                </button>
                            </header>
                            <ul className="tarefas-projeto-board__cards">
                                {colProjects.map((p) => (
                                    <li key={p.id}>
                                        <ProjetoKanbanProjectCard
                                            project={p}
                                            pipeline={pipeline}
                                            isDragging={drag.draggingId === p.id}
                                            onMove={(col) => moveProject(p.id, col)}
                                            onCardPointerDown={drag.onCardPointerDown}
                                        />
                                    </li>
                                ))}
                            </ul>
                        </article>
                    );
                })}
            </div>
        </>
    );
}