import type { CSSProperties } from 'react';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import {
    PROJECT_BOARD_COLUMNS,
    normalizeProjectBoardStatus,
    normalizeProjectPriority,
    projectBoardAccent
} from '../../domain/projectBoard';
import { projectCompletionPct } from '../../domain/projectMeta';
import { formatProjetoDueShort, projetoDueUrgency } from '../../domain/projetosHubStats';
import { ProjetoMemberStack } from './ProjetoMemberStack';
import type { LifeProject, ProjectBoardStatus } from '../../types';
import type { useProjetoKanbanDrag } from '../../hooks/useProjetoKanbanDrag';

type DragApi = ReturnType<typeof useProjetoKanbanDrag>;

type Props = {
    project: LifeProject;
    pipeline: ProjectBoardStatus[];
    isDragging?: boolean;
    onMove: (column: ProjectBoardStatus) => void;
    onCardPointerDown: DragApi['onCardPointerDown'];
};

const PRIORITY_LABEL: Record<string, string> = {
    alta: 'Alta',
    media: 'Média',
    baixa: 'Baixa'
};

export function ProjetoKanbanProjectCard({
    project,
    pipeline,
    isDragging,
    onMove,
    onCardPointerDown
}: Props) {
    const status = normalizeProjectBoardStatus(project.boardStatus);
    const accent = projectBoardAccent(status);
    const total = project.taskCount ?? 0;
    const done = Number(project.taskCountsByColumn?.done ?? 0);
    const pct = projectCompletionPct(project);
    const priorityKey = normalizeProjectPriority(project.priority);
    const due = formatProjetoDueShort(project.dueDate);
    const urgency = projetoDueUrgency(project.dueDate);
    const tags = (project.tags ?? []).slice(0, 2);

    return (
        <div
            className={`tarefas-projeto-board__card tarefas-projeto-board__card--project tarefas-projeto-board__card--visual${
                isDragging ? ' is-dragging' : ''
            }`}
            style={{ '--tarefas-projeto-card-accent': accent } as CSSProperties}
        >
            <button
                type="button"
                className="tarefas-projeto-board__card-open tarefas-projeto-board__card-open--draggable"
                onPointerDown={(e) => {
                    const card = e.currentTarget.closest('.tarefas-projeto-board__card') as HTMLElement | null;
                    const rect = (card ?? e.currentTarget).getBoundingClientRect();
                    onCardPointerDown(
                        e,
                        {
                            projectId: project.id,
                            fromColumn: status,
                            accent,
                            title: project.title
                        },
                        rect.width,
                        rect.height
                    );
                }}
            >
                <span className="tarefas-projeto-board__card-accent-bar" aria-hidden />
                <span className="tarefas-projeto-board__card-top">
                    <span
                        className={`tarefas-projeto-board__prio tarefas-projeto-board__prio--${priorityKey}`}
                        title={PRIORITY_LABEL[priorityKey] ?? priorityKey}
                    />
                    {tags.length > 0 ? (
                        <span className="tarefas-projeto-board__card-tags" aria-hidden>
                            {tags.map((t) => (
                                <span key={t} className="tarefas-projeto-board__card-tag">
                                    {t}
                                </span>
                            ))}
                        </span>
                    ) : null}
                </span>
                <span className="tarefas-projeto-board__card-title">{project.title}</span>
                <div className="tarefas-projeto-board__card-progress" aria-label={`${pct}% concluído`}>
                    <div
                        className="tarefas-projeto-board__card-progress-fill"
                        style={{ width: `${pct}%`, background: accent }}
                    />
                </div>
                <span className="tarefas-projeto-board__card-progress-label">
                    {total ? (
                        <>
                            <strong>{done}</strong>/{total} concluídas · {pct}%
                        </>
                    ) : (
                        'Sem tarefas ainda'
                    )}
                </span>
                <span className="tarefas-projeto-board__card-bottom">
                    {due ? (
                        <span
                            className={`tarefas-projeto-board__card-due tarefas-projeto-board__card-due--${urgency ?? 'ok'}`}
                        >
                            <MaterialIcon name="event" variant="app" opticalSize={14} />
                            {due}
                        </span>
                    ) : (
                        <span className="tarefas-projeto-board__card-due tarefas-projeto-board__card-due--none">
                            Sem prazo
                        </span>
                    )}
                    <ProjetoMemberStack members={project.members ?? []} limit={3} />
                </span>
            </button>
            <details className="tarefas-projeto-board__card-menu" onClick={(e) => e.stopPropagation()}>
                <summary aria-label="Mover projeto">
                    <MaterialIcon name="drive_file_move" variant="app" opticalSize={16} />
                </summary>
                <div className="tarefas-projeto-board__card-menu-panel" role="menu">
                    <span className="tarefas-projeto-board__card-menu-kicker">Mover para</span>
                    {pipeline
                        .filter((col) => col !== status)
                        .map((col) => (
                            <button
                                key={col}
                                type="button"
                                role="menuitem"
                                className="tarefas-projeto-board__card-menu-item"
                                onClick={() => onMove(col)}
                            >
                                <span
                                    className="tarefas-projeto-board__card-menu-dot"
                                    style={{ background: projectBoardAccent(col) }}
                                />
                                {PROJECT_BOARD_COLUMNS[col].label}
                            </button>
                        ))}
                </div>
            </details>
        </div>
    );
}