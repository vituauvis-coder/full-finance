import type { CSSProperties } from 'react';
import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { MovementSummaryCard, MovementSummaryCardsGrid } from '../../../components/finance/MovementSummaryCard';
import type { EstudosHomeStats } from '../domain/estudosHomeStats';

type Props = {
    stats: EstudosHomeStats;
};

export function EstudosHomeHero({ stats }: Props) {
    const empty = stats.courseCount === 0;

    return (
        <div className="movements-treemap-hero movements-treemap-hero--estudos">
            <MovementSummaryCardsGrid
                group="estudos"
                ariaLabel="Resumo dos estudos"
                className="estudos-summary-metrics estudos-summary-metrics--stack movements-treemap-hero__summary"
            >
                <MovementSummaryCard
                    cardId="estudos-summary-courses"
                    tone="balance"
                    icon="menu_book"
                    title="Cursos"
                    description="Formações e cursos cadastrados"
                    value={String(stats.courseCount)}
                />
                <MovementSummaryCard
                    cardId="estudos-summary-disciplines"
                    tone="savings"
                    icon="library_books"
                    title="Disciplinas"
                    description="Itens de conteúdo nos cursos"
                    value={String(stats.disciplineCount)}
                />
                <MovementSummaryCard
                    cardId="estudos-summary-progress"
                    tone="cofrinhos"
                    icon="trending_up"
                    title="Progresso médio"
                    description="Média de conclusão entre os cursos"
                    value={`${stats.averageProgress}%`}
                    hint={
                        stats.inProgressCount > 0
                            ? `${stats.inProgressCount} em andamento`
                            : stats.completedCount > 0
                              ? `${stats.completedCount} concluído(s)`
                              : undefined
                    }
                />
            </MovementSummaryCardsGrid>

            <div
                className="movements-treemap-hero__map treemap-container estudos-home-spotlight"
                aria-label="Visão geral do estudo"
            >
                {empty ? (
                    <div className="treemap-empty estudos-home-spotlight__empty">
                        <MaterialIcon name="school" variant="app" className="estudos-home-spotlight__empty-icon" />
                        <h2 className="estudos-home-spotlight__title">Organize suas formações</h2>
                        <p className="estudos-home-spotlight__lead">
                            Cursos, disciplinas, caderno e exercícios no mesmo lugar — dados só da sua conta.
                        </p>
                        <p className="estudos-home-spotlight__hint">
                            Use <strong>Novo curso</strong> no topo da página para começar.
                        </p>
                    </div>
                ) : (
                    <div className="estudos-home-spotlight__filled">
                        <div
                            className="estudos-home-spotlight__ring"
                            role="img"
                            aria-label={`Progresso médio ${stats.averageProgress} por cento`}
                            style={
                                {
                                    '--estudos-ring-pct': `${stats.averageProgress}`
                                } as CSSProperties
                            }
                        >
                            <span className="estudos-home-spotlight__ring-value">{stats.averageProgress}%</span>
                            <span className="estudos-home-spotlight__ring-label">média geral</span>
                        </div>
                        <ul className="estudos-home-spotlight__status-list">
                            <li>
                                <MaterialIcon name="play_circle" variant="app" />
                                <span>
                                    <strong>{stats.inProgressCount}</strong> em andamento
                                </span>
                            </li>
                            <li>
                                <MaterialIcon name="check_circle" variant="app" />
                                <span>
                                    <strong>{stats.completedCount}</strong> concluídos
                                </span>
                            </li>
                            <li>
                                <MaterialIcon name="auto_stories" variant="app" />
                                <span>
                                    <strong>{stats.disciplineCount}</strong> disciplinas
                                </span>
                            </li>
                        </ul>
                    </div>
                )}
            </div>
        </div>
    );
}