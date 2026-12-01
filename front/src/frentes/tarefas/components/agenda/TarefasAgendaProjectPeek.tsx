import type { CSSProperties } from 'react';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import {
    Dialog,
    DialogBody,
    DialogCloseButton,
    DialogFooter,
    DialogHeader,
    DialogPanel,
    DialogTitle
} from '../../../../components/ui/dialog';
import { formatAgendaProjectPeriodFromProject } from '../../domain/agendaProjects';
import { normalizeProjectBoardStatus, projectBoardLabel } from '../../domain/projectBoard';
import { projetosCategoryColor } from '../../domain/tarefasHome';
import { projectColumnBreakdown, projectCompletionPct } from '../../domain/projectMeta';
import type { LifeProject, LifeTaskCategory } from '../../types';

type Props = {
    open: boolean;
    project: LifeProject | null;
    onClose: () => void;
    onOpenFull: (projectId: string) => void;
    categories: LifeTaskCategory[];
};

function taskCountLabel(n: number): string {
    if (n === 1) return '1 tarefa no projeto';
    return `${n} tarefas no projeto`;
}

export function TarefasAgendaProjectPeek({ open, project, onClose, onOpenFull, categories }: Props) {
    if (!open || !project) return null;

    const phase = normalizeProjectBoardStatus(project.boardStatus);
    const accent = projetosCategoryColor(categories);
    const pct = projectCompletionPct(project);
    const breakdown = projectColumnBreakdown(project);
    const periodLabel = formatAgendaProjectPeriodFromProject(project) ?? 'Sem datas definidas';
    const taskTotal = project.taskCount ?? 0;

    return (
        <Dialog open={open} onClose={onClose} id="tarefas-agenda-project-peek-dialog">
            <DialogPanel size="lg" className="tarefas-detail-dialog tarefas-agenda-peek-panel tarefas-agenda-project-peek">
                <div
                    className="tarefas-agenda-peek-panel__accent"
                    style={{ '--peek-accent': accent } as CSSProperties}
                    aria-hidden
                />
                <DialogHeader>
                    <DialogTitle>Projeto na agenda</DialogTitle>
                    <DialogCloseButton />
                </DialogHeader>
                <DialogBody>
                    <article className="tarefas-agenda-project-peek__sheet">
                        <header
                            className="tarefas-agenda-project-peek__hero"
                            style={{ '--proj-accent': accent } as CSSProperties}
                        >
                            <span className="tarefas-agenda-project-peek__chip">Projeto</span>
                            <span className="tarefas-agenda-project-peek__phase">{projectBoardLabel(phase)}</span>
                            {project.priority ? (
                                <span className="tarefas-agenda-project-peek__priority">
                                    Prioridade · {project.priority}
                                </span>
                            ) : null}
                        </header>

                        <div className="tarefas-agenda-project-peek__body">
                            <h2 className="tarefas-agenda-project-peek__title">{project.title}</h2>

                            <p className="tarefas-agenda-project-peek__range">
                                <MaterialIcon name="date_range" variant="app" opticalSize={18} />
                                {periodLabel}
                            </p>

                            <div className="tarefas-agenda-project-peek__progress">
                                <header>
                                    <span>Progresso</span>
                                    <strong>{pct}%</strong>
                                </header>
                                <div className="tarefas-agenda-project-peek__progress-bar" aria-hidden>
                                    <span style={{ width: `${pct}%`, background: accent }} />
                                </div>
                                <p className="tarefas-agenda-project-peek__task-total">{taskCountLabel(taskTotal)}</p>
                            </div>

                            <ul className="tarefas-agenda-project-peek__columns" aria-label="Tarefas por fase">
                                {breakdown.map((row) => (
                                    <li key={row.key}>
                                        <span className="tarefas-agenda-project-peek__col-label">{row.label}</span>
                                        <span className="tarefas-agenda-project-peek__col-count">{row.count}</span>
                                    </li>
                                ))}
                            </ul>

                            {project.tags?.length ? (
                                <ul className="tarefas-agenda-project-peek__tags">
                                    {project.tags.map((t) => (
                                        <li key={t}>{t}</li>
                                    ))}
                                </ul>
                            ) : null}

                            <p
                                className={`tarefas-agenda-project-peek__desc${
                                    !project.description?.trim() ? ' is-empty' : ''
                                }`}
                            >
                                {project.description?.trim() ||
                                    'Sem descrição. Abra o painel completo para editar detalhes.'}
                            </p>
                        </div>
                    </article>
                </DialogBody>
                <DialogFooter className="tarefas-detail-dialog__footer tarefas-agenda-project-peek__footer">
                    <span />
                    <div className="tarefas-detail-dialog__footer-main">
                        <button type="button" className="tarefas-detail__btn tarefas-detail__btn--ghost" onClick={onClose}>
                            Fechar
                        </button>
                        <button
                            type="button"
                            className="tarefas-detail__btn tarefas-detail__btn--primary"
                            onClick={() => onOpenFull(project.id)}
                        >
                            <MaterialIcon name="open_in_full" variant="app" opticalSize={18} />
                            Painel do projeto
                        </button>
                    </div>
                </DialogFooter>
            </DialogPanel>
        </Dialog>
    );
}