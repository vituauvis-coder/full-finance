import { Fragment, useMemo } from 'react';
import type { CofrinhoApplication, CofrinhoBucket, CofrinhoBucketGoal } from '../../domain/cofrinhoAggregations';
import type { CofrinhoMonthlyBalance } from '../../domain/cofrinhoMonthlyBalances';
import type { Movement } from '../../../../lib/types/finance';
import { groupCofrinhoBucketsForDisplay } from '../../domain/cofrinhoBucketGroups';
import { cofrinhoGoalCardsTableTotals } from '../../domain/cofrinhoGoalCardsTableTotals';
import { CofrinhoBucketCard } from './CofrinhoBucketCard';
import { CofrinhoGoalCardsTableFooter } from './CofrinhoGoalCardsTableFooter';

type Props = {
    buckets: CofrinhoBucket[];
    applications: CofrinhoApplication[];
    expenses: Movement[];
    goals: CofrinhoBucketGoal[];
    monthlyBalances: CofrinhoMonthlyBalance[];
    currency: string;
    goalYear: number;
    onEdit: (bucket: CofrinhoBucket) => void;
    onAllocate: (bucketId: string) => void;
    onOpenHistory: (bucket: CofrinhoBucket) => void;
    onReconcile: (bucket: CofrinhoBucket) => void;
};

export function CofrinhoGoalCardsGrid({
    buckets,
    applications,
    expenses,
    goals,
    monthlyBalances,
    currency,
    goalYear,
    onEdit,
    onAllocate,
    onOpenHistory,
    onReconcile
}: Props) {
    const tableTotals = useMemo(
        () =>
            cofrinhoGoalCardsTableTotals(
                buckets,
                applications,
                expenses,
                goals,
                monthlyBalances,
                goalYear
            ),
        [buckets, applications, expenses, goals, monthlyBalances, goalYear]
    );

    if (buckets.length === 0) {
        return (
            <section className="zero-budget__blocks-section cofrinhos-page__section" aria-label="Caixinhas">
                <div className="goals-empty-state zero-budget__empty">
                    <div className="goals-empty-state__icon" aria-hidden="true">
                        <i className="fas fa-boxes-stacked"></i>
                    </div>
                    <p className="goals-empty-state__title">Nenhuma caixinha</p>
                    <p className="goals-empty-state__text zero-budget__empty-hint">
                        Use «Nova» no topo para criar a primeira caixinha.
                    </p>
                </div>
            </section>
        );
    }

    const sections = groupCofrinhoBucketsForDisplay(buckets);

    return (
        <section className="zero-budget__blocks-section cofrinhos-page__section" aria-label="Caixinhas">
            <div className="cofrinhos-buckets-table" role="table" id="cofrinhos-goal-cards" aria-label="Caixinhas">
                <div className="cofrinhos-buckets-table__header" role="row">
                    <span role="columnheader" className="cofrinhos-buckets-table__th-name">
                        Caixinha
                    </span>
                    <span role="columnheader" className="cofrinhos-buckets-table__th-num">
                        Meta
                    </span>
                    <span role="columnheader" className="cofrinhos-buckets-table__th-num cofrinhos-buckets-table__th-valor">
                        Valor aportado
                    </span>
                    <span
                        role="columnheader"
                        className="cofrinhos-buckets-table__th-num"
                        title="Aportes + rendimento registrado"
                    >
                        Total
                    </span>
                    <span role="columnheader" className="cofrinhos-buckets-table__th-progress">
                        Progresso
                    </span>
                    <span
                        role="columnheader"
                        className="cofrinhos-buckets-table__th-num cofrinhos-buckets-table__th-pace"
                        title="Aporte médio por mês até o prazo da meta"
                    >
                        Ritmo
                    </span>
                    <span className="cofrinhos-buckets-table__th-actions" role="columnheader">
                        Ação
                    </span>
                </div>
                <ul className="cofrinhos-buckets-table__body" role="rowgroup">
                    {sections.map((section) => (
                        <Fragment key={section.id}>
                            <li
                                id={section.id === 'viagem' ? 'cofrinhos-goal-cards-viagens' : undefined}
                                className="cofrinhos-buckets-table__category"
                                role="row"
                                aria-label={section.title}
                            >
                                <div className="cofrinhos-buckets-table__category-inner" role="rowheader">
                                    <span className="cofrinhos-buckets-table__category-title">{section.title}</span>
                                    <span className="cofrinhos-buckets-table__category-count" aria-hidden="true">
                                        {section.buckets.length}
                                    </span>
                                </div>
                            </li>
                            {section.buckets.map((b) => (
                                <CofrinhoBucketCard
                                    key={b.id}
                                    bucket={b}
                                    buckets={buckets}
                                    applications={applications}
                                    expenses={expenses}
                                    goals={goals}
                                    monthlyBalances={monthlyBalances}
                                    currency={currency}
                                    goalYear={goalYear}
                                    onEdit={onEdit}
                                    onAllocate={onAllocate}
                                    onOpenHistory={onOpenHistory}
                                    onReconcile={onReconcile}
                                />
                            ))}
                        </Fragment>
                    ))}
                </ul>
                <CofrinhoGoalCardsTableFooter totals={tableTotals} currency={currency} goalYear={goalYear} />
            </div>
        </section>
    );
}