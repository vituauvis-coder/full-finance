import { useState } from 'react';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { formatBRL } from '../../utils/map-utils';
import type { buildOrcamentoSnapshot } from './orcamento-model';
import { depositsByMonthKey, monthShortPt } from './orcamento-model';
import { OrcamentoGoalDonut } from './OrcamentoGoalDonut';
import { OrcamentoPaymentDonut } from './OrcamentoPaymentDonut';
import { OrcamentoFlowPanel, type FlowRow } from './OrcamentoFlowPanel';

type Snap = ReturnType<typeof buildOrcamentoSnapshot>;

export type OrcamentoPerspective = 'total' | 'month';

type MonthPayment = {
    total: number;
    pixPaid: number;
    cardSingle: number;
    cardInstallmentTotal: number;
    cardInstallmentMonthly: number;
};

type AportesView = 'aportes' | 'fluxo';

type Props = {
    snap: Snap;
    perspective: OrcamentoPerspective;
    monthLabel: string;
    monthPayment: MonthPayment;
    flowRows: FlowRow[];
    onOpenHistory: () => void;
    onOpenAporte: () => void;
};

export function OrcamentoOverview({
    snap,
    perspective,
    monthLabel,
    monthPayment,
    flowRows,
    onOpenHistory,
    onOpenAporte
}: Props) {
    const [aportesView, setAportesView] = useState<AportesView>('aportes');
    const depositsByMonth = depositsByMonthKey(snap.deposits);

    return (
        <section className="orc-overview" aria-label="Panorama da meta">
            <article className="orc-overview__block orc-overview__block--chart" aria-label="Gráfico da meta">
                <OrcamentoGoalDonut
                    effectiveGoal={snap.accumulation.meta}
                    totalCaps={snap.totalCaps}
                    saldoDisponivel={snap.accumulation.saldoDisponivel}
                    usadoViagem={snap.accumulation.usadoViagem}
                    faltaJuntar={snap.accumulation.faltaJuntar}
                />
            </article>

            <article className="orc-overview__block orc-overview__block--aportes" aria-label="Cofrinho e aportes">
                <div className="orc-aportes__top">
                    <span className="orc-aportes__eyebrow">Cofrinho</span>
                    <div className="orc-aportes__tools">
                        <button type="button" className="orc-aportes__icon" onClick={onOpenHistory} aria-label="Histórico">
                            <MaterialIcon name="history" variant="app" opticalSize={17} />
                        </button>
                        <button type="button" className="orc-aportes__aportar" onClick={onOpenAporte}>
                            <MaterialIcon name="add" variant="app" opticalSize={15} />
                            Aportar
                        </button>
                    </div>
                </div>
                <strong
                    className="orc-aportes__balance"
                    title="Total aportado no cofrinho (+ rendimento, se houver). O gráfico e «usados» são o mesmo uso do saldo na viagem."
                >
                    {formatBRL(snap.cofrinhoAportesTotal)}
                </strong>
                <span className="orc-aportes__count">
                    {snap.depositCount} {snap.depositCount === 1 ? 'aporte' : 'aportes'}
                    {snap.cofrinhoRendimento > 0 ? <> · +{formatBRL(snap.cofrinhoRendimento)} rend.</> : null}
                    {snap.accumulation.usadoViagem > 0 ? (
                        <>
                            {' '}
                            · {formatBRL(snap.accumulation.usadoViagem)} usados
                        </>
                    ) : null}
                </span>

                <ul className="orc-aportes__pace" aria-label="Ritmo de aportes">
                    <li>
                        <em>Por mês</em>
                        <strong>
                            {snap.contributionMonthKeys.length > 0 ? formatBRL(snap.monthlyNeed ?? 0) : '—'}
                        </strong>
                    </li>
                    <li>
                        <em>Meses</em>
                        <strong>
                            {snap.contributionMonthKeys.length > 0 ? snap.contributionMonthKeys.length : '—'}
                        </strong>
                    </li>
                    <li>
                        <em>Este mês</em>
                        <strong className="is-turquesa">{formatBRL(snap.currentMonthTotal)}</strong>
                    </li>
                </ul>

                <div className="orc-aportes__views" role="tablist" aria-label="Cofrinho">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={aportesView === 'aportes'}
                        className={`orc-aportes__view-btn${aportesView === 'aportes' ? ' is-active' : ''}`}
                        onClick={() => setAportesView('aportes')}
                    >
                        Aportes
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={aportesView === 'fluxo'}
                        className={`orc-aportes__view-btn${aportesView === 'fluxo' ? ' is-active' : ''}`}
                        onClick={() => setAportesView('fluxo')}
                    >
                        Fluxo
                    </button>
                </div>

                {aportesView === 'aportes' ? (
                    <PaceMonthCalendar snap={snap} depositsByMonth={depositsByMonth} />
                ) : (
                    <OrcamentoFlowPanel rows={flowRows} monthlyNeed={snap.monthlyNeed ?? 0} />
                )}

            </article>

            <article className="orc-overview__block orc-overview__block--categories" aria-label="Gastos por forma de pagamento">
                <OrcamentoPaymentDonut
                    mode={perspective}
                    monthLabel={monthLabel}
                    total={perspective === 'month' ? monthPayment.total : snap.spentTotal}
                    pixPaid={perspective === 'month' ? monthPayment.pixPaid : snap.expensePay.pixPaid}
                    cardSingle={
                        perspective === 'month' ? monthPayment.cardSingle : (snap.expensePay.cardSingle ?? 0)
                    }
                    cardInstallmentTotal={
                        perspective === 'month'
                            ? monthPayment.cardInstallmentTotal
                            : (snap.expensePay.cardInstallmentTotal ?? 0)
                    }
                    cardInstallmentMonthly={
                        perspective === 'month'
                            ? monthPayment.cardInstallmentMonthly
                            : snap.expensePay.cardInstallmentMonthly
                    }
                />
            </article>
        </section>
    );
}

function PaceMonthCalendar({
    snap,
    depositsByMonth
}: {
    snap: Snap;
    depositsByMonth: Record<string, number>;
}) {
    if (snap.contributionMonthKeys.length === 0) return null;

    const keys = snap.contributionMonthKeys;
    return (
        <div className="orc-month-cal orc-month-cal--aportes" aria-label="Meses até a viagem">
            {keys.map((key) => {
                const deposited = depositsByMonth[key] ?? 0;
                const isCurrent = key === snap.pace.currentMonthKey;
                const isTrip = key === snap.pace.tripMonthKey;
                const target = snap.monthlyNeed;
                const hit = target != null && target > 0 && deposited >= target - 0.01;
                return (
                    <div
                        key={key}
                        className={`orc-month-cal__cell${isCurrent ? ' is-current' : ''}${isTrip ? ' is-trip' : ''}${hit ? ' is-hit' : ''}${deposited > 0 ? ' has-deposit' : ''}`}
                    >
                        <span className="orc-month-cal__month">{monthShortPt(key)}</span>
                        <strong className="orc-month-cal__dep">{deposited > 0 ? formatBRL(deposited) : '—'}</strong>
                        {isTrip ? <span className="orc-month-cal__pin" aria-hidden /> : null}
                    </div>
                );
            })}
        </div>
    );
}