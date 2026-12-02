import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { formatBRL } from '../../../lib/format';
import type { Account } from '../../../lib/types/finance';
import { goalTypeMeta } from '../domain/goalTypes';
import { goalProgressPercent, goalRemainingAmount, goalSavedAmount } from '../domain/goalProgress';
import { linkedAccountLabel } from '../domain/linkableAccounts';
import type { LifeGoal } from '../types';

type Props = {
    goal: LifeGoal;
    currency: string;
    accounts: Account[];
    onEdit: (id: string) => void;
    onDelete: (id: string) => void;
};

export function MetaCard({ goal, currency, accounts, onEdit, onDelete }: Props) {
    const type = goalTypeMeta(goal.goalType);
    const saved = goalSavedAmount(goal.currentAmount);
    const target = Math.max(0, Number(goal.targetAmount) || 0);
    const progress = goalProgressPercent(saved, target);
    const remaining = goalRemainingAmount(saved, target);
    const where = linkedAccountLabel(accounts, goal.linkedAccountIds ?? []);

    return (
        <article
            className="meta-card"
            data-goal-id={goal.id}
            style={{ '--meta-accent': type.accent } as React.CSSProperties}
        >
            <header className="meta-card__head">
                <span className="meta-card__type-badge" aria-hidden="true">
                    {type.emoji}
                </span>
                <h3 className="meta-card__title" title={goal.name}>
                    {goal.name}
                </h3>
                <div className="meta-card__actions">
                    <button
                        type="button"
                        className="meta-card__icon-btn"
                        title="Editar"
                        aria-label="Editar objetivo"
                        onClick={() => onEdit(goal.id)}
                    >
                        <MaterialIcon name="edit" variant="app" opticalSize={18} weight={400} />
                    </button>
                    <button
                        type="button"
                        className="meta-card__icon-btn meta-card__icon-btn--danger"
                        title="Excluir"
                        aria-label="Excluir objetivo"
                        onClick={() => onDelete(goal.id)}
                    >
                        <MaterialIcon name="delete" variant="app" opticalSize={18} weight={400} />
                    </button>
                </div>
            </header>

            <p className="meta-card__type-label">{type.label}</p>

            <div
                className="meta-card__progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress)}
                aria-label="Progresso do objetivo"
            >
                <span className="meta-card__progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <p className="meta-card__progress-caption">{progress.toFixed(1)}% do alvo</p>

            <dl className="meta-card__stats">
                <div>
                    <dt>Já guardado</dt>
                    <dd>{formatBRL(saved, currency)}</dd>
                </div>
                <div>
                    <dt>Meta</dt>
                    <dd>{formatBRL(target, currency)}</dd>
                </div>
                <div>
                    <dt>Falta</dt>
                    <dd>{remaining > 0 ? formatBRL(remaining, currency) : 'Concluído'}</dd>
                </div>
                <div className="meta-card__stats-row--account">
                    <dt>Onde guarda</dt>
                    <dd>{where}</dd>
                </div>
            </dl>
        </article>
    );
}