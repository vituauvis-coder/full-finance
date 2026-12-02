import { formatBRL } from '../../../lib/format';
import type { MetasHomeStats } from '../domain/metasHomeStats';

type Props = {
    stats: MetasHomeStats;
    currency: string;
};

export function MetasHomeHero({ stats, currency }: Props) {
    return (
        <div className="movements-treemap-hero metas-home-hero">
            <div className="movements-treemap-hero__summary movements-summary metas-home-hero__summary">
                <article className="movement-summary-card">
                    <div className="card-icon balance" aria-hidden="true">
                        <span className="metas-home-hero__emoji">🎯</span>
                    </div>
                    <div className="movement-summary-card__body">
                        <span className="movement-summary-card__label">Objetivos ativos</span>
                        <strong className="movement-summary-card__value">{stats.count}</strong>
                    </div>
                </article>
                <article className="movement-summary-card">
                    <div className="card-icon balance" aria-hidden="true">
                        <span className="metas-home-hero__emoji">💰</span>
                    </div>
                    <div className="movement-summary-card__body">
                        <span className="movement-summary-card__label">Já guardado</span>
                        <strong className="movement-summary-card__value">{formatBRL(stats.totalSaved, currency)}</strong>
                    </div>
                </article>
                <article className="movement-summary-card">
                    <div className="card-icon balance" aria-hidden="true">
                        <span className="metas-home-hero__emoji">📈</span>
                    </div>
                    <div className="movement-summary-card__body">
                        <span className="movement-summary-card__label">Progresso médio</span>
                        <strong className="movement-summary-card__value">
                            {stats.count > 0 ? `${stats.averageProgress.toFixed(0)}%` : '—'}
                        </strong>
                    </div>
                </article>
            </div>
        </div>
    );
}