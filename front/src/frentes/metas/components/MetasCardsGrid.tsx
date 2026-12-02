import type { Account } from '../../../lib/types/finance';
import type { LifeGoal } from '../types';
import { MetaCard } from './MetaCard';

type Props = {
    goals: LifeGoal[];
    currency: string;
    accounts: Account[];
    onEdit: (id: string) => void;
    onDelete: (id: string) => void;
};

export function MetasCardsGrid({ goals, currency, accounts, onEdit, onDelete }: Props) {
    if (!goals.length) {
        return (
            <div className="metas-grid metas-grid--empty">
                <div className="goals-empty-state zero-budget__empty">
                    <div className="goals-empty-state__icon" aria-hidden="true">
                        <span className="metas-empty-emoji">🎯</span>
                    </div>
                    <p className="goals-empty-state__title">Nenhum objetivo ainda</p>
                    <p className="goals-empty-state__text zero-budget__empty-hint">
                        Crie um objetivo, defina quanto já guardou e, se quiser, indique em qual conta esse dinheiro
                        fica — só como referência.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="metas-grid" role="list" aria-label="Objetivos">
            {goals.map((goal) => (
                <MetaCard
                    key={goal.id}
                    goal={goal}
                    currency={currency}
                    accounts={accounts}
                    onEdit={onEdit}
                    onDelete={onDelete}
                />
            ))}
        </div>
    );
}