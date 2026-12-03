import { formatBRL } from '../../../../lib/format';
import type { CofrinhoGoalCardsTableTotals } from '../../domain/cofrinhoGoalCardsTableTotals';

type Props = {
    totals: CofrinhoGoalCardsTableTotals;
    currency: string;
    goalYear: number;
};

export function CofrinhoGoalCardsTableFooter({ totals, currency, goalYear }: Props) {
    const overallPct =
        totals.meta > 0 ? Math.min(100, Math.round((totals.accumulated / totals.meta) * 100)) : 0;

    return (
        <div className="cofrinhos-buckets-table__footer" role="row">
            <span className="cofrinho-bucket-table__cell cofrinho-bucket-table__cell--name" role="cell">
                <span className="cofrinhos-buckets-table__footer-label">Total</span>
            </span>

            <span
                className="cofrinho-bucket-table__cell cofrinho-bucket-table__cell--meta cofrinho-bucket-table__cell--num"
                role="cell"
            >
                {totals.meta > 0 ? (
                    <strong className="cofrinho-bucket-table__meta-amount">{formatBRL(totals.meta, currency)}</strong>
                ) : (
                    <span className="cofrinho-bucket-table__meta-unset">—</span>
                )}
            </span>

            <span
                className="cofrinho-bucket-table__cell cofrinho-bucket-table__cell--valor cofrinho-bucket-table__cell--num"
                role="cell"
            >
                <span className="cofrinho-bucket-table__meta-stack">
                    <strong className="cofrinho-bucket-table__valor">
                        {formatBRL(totals.contributed, currency)}
                    </strong>
                    {totals.remainingToGoal > 0.004 ? (
                        <span
                            className="cofrinhos-buckets-table__footer-valor-hint"
                            title="Soma do que falta até as metas do ano (considerando rendimento)"
                        >
                            Falta aportar {formatBRL(totals.remainingToGoal, currency)}
                        </span>
                    ) : totals.meta > 0 ? (
                        <span className="cofrinhos-buckets-table__footer-valor-hint">Metas atingidas</span>
                    ) : null}
                </span>
            </span>

            <span
                className="cofrinho-bucket-table__cell cofrinho-bucket-table__cell--yield cofrinho-bucket-table__cell--num"
                role="cell"
            >
                <strong className="cofrinho-bucket-table__yield-total">
                    {formatBRL(totals.accumulated, currency)}
                </strong>
            </span>

            <span className="cofrinho-bucket-table__cell cofrinho-bucket-table__cell--progress" role="cell">
                {totals.meta > 0 ? (
                    <>
                        <span className="cofrinho-bucket-table__progress-pct">{overallPct}%</span>
                        <span
                            className="cofrinho-bucket-table__progress"
                            role="progressbar"
                            aria-valuenow={overallPct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`${overallPct}% das metas em ${goalYear}`}
                        >
                            <span style={{ width: `${overallPct.toFixed(1)}%` }} />
                        </span>
                    </>
                ) : (
                    <span className="cofrinho-bucket-table__meta-unset">—</span>
                )}
            </span>

            <span
                className="cofrinho-bucket-table__cell cofrinho-bucket-table__cell--pace cofrinho-bucket-table__cell--num"
                role="cell"
                title={
                    totals.paceBucketCount > 0
                        ? `Soma do ritmo mensal sugerido em ${totals.paceBucketCount} caixinha(s) com meta e prazo`
                        : undefined
                }
            >
                {totals.pacePerMonth > 0.004 ? (
                    <span className="cofrinho-bucket-table__pace-stack">
                        <strong className="cofrinho-bucket-table__pace-value">
                            +{formatBRL(totals.pacePerMonth, currency)}
                        </strong>
                        <span className="cofrinho-bucket-table__pace-hint">/mês</span>
                    </span>
                ) : (
                    <span className="cofrinho-bucket-table__meta-unset">—</span>
                )}
            </span>

            <span className="cofrinho-bucket-table__cell cofrinho-bucket-table__cell--actions" role="cell" />
        </div>
    );
}