import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { formatBRL } from '../../utils/map-utils';
import { monthAndYear } from '@motor/viagens/calendar-format.js';
import type { buildOrcamentoSnapshot } from './orcamento-model';

type Snap = ReturnType<typeof buildOrcamentoSnapshot>;
type PlanRow = Snap['monthlyPlan'][number];

type Props = {
    rows: PlanRow[];
    monthKey: string;
    monthlyNeed: number;
    contributionCount: number;
    onMonthKey: (monthKey: string) => void;
    onOpenHistory: () => void;
    onOpenAporte: () => void;
};

function moneyOrDash(value: number): string {
    return value > 0 ? formatBRL(value) : '—';
}

function shortMonth(monthKey: string): string {
    const label = monthAndYear(monthKey) || monthKey;
    return label.replace(/ de \d{4}$/, '').slice(0, 3);
}

export function OrcamentoMonthlyPlan({
    rows,
    monthKey,
    monthlyNeed,
    contributionCount,
    onMonthKey,
    onOpenHistory,
    onOpenAporte
}: Props) {
    const selected = rows.find((row) => row.monthKey === monthKey) ?? rows[0];
    const label = selected ? monthAndYear(selected.monthKey) || selected.monthKey : '—';
    const aporteMeta = selected?.aportePrevisto || (contributionCount > 0 ? monthlyNeed : 0);
    const aporteDone = selected?.aporteRealizado ?? 0;
    const aportePct = aporteMeta > 0 ? Math.min(100, (aporteDone / aporteMeta) * 100) : 0;

    const payments = [
        { id: 'external', label: 'Externos', value: selected?.externalDue ?? 0, tone: 'ok' },
        { id: 'cofrinho', label: 'Cofrinho', value: selected?.origemCofrinhoConfirmada ?? 0, tone: 'muted' },
        { id: 'pending', label: 'Pendente', value: selected?.origemPendente ?? 0, tone: 'warn' },
        { id: 'withdraw', label: 'Retirada', value: selected?.retiradaEfetiva ?? 0, tone: 'ok' }
    ];

    return (
        <section className="orc-block orc-block--plan" aria-labelledby="orc-plan-title">
            <header className="orc-block__head">
                <h3 id="orc-plan-title" className="orc-block__title">
                    Planejamento mensal
                </h3>
                <div className="orc-aportes__tools">
                    <button type="button" className="orc-aportes__icon" onClick={onOpenHistory} aria-label="Histórico">
                        <MaterialIcon name="history" variant="app" opticalSize={17} />
                    </button>
                    <button type="button" className="orc-aportes__aportar" onClick={onOpenAporte}>
                        <MaterialIcon name="add" variant="app" opticalSize={15} />
                        Aportar
                    </button>
                </div>
            </header>

            <div className="orc-plan__months" role="tablist" aria-label="Meses do planejamento">
                {rows.map((row) => {
                    const selectedMonth = row.monthKey === selected?.monthKey;
                    return (
                        <button
                            key={row.monthKey}
                            type="button"
                            role="tab"
                            aria-selected={selectedMonth}
                            className={`orc-plan__month-link${selectedMonth ? ' is-selected' : ''}${row.embark ? ' is-embark' : ''}`}
                            onClick={() => onMonthKey(row.monthKey)}
                        >
                            {shortMonth(row.monthKey)}
                        </button>
                    );
                })}
            </div>

            {selected ? (
                <div className="orc-plan__stage" aria-label={`Detalhe de ${label}`}>
                    <div className="orc-plan__hero">
                        <strong className="orc-plan__value">{moneyOrDash(selected.effort)}</strong>
                        <span className="orc-plan__kicker">esforço do mês</span>
                    </div>

                    <div className="orc-plan__rows">
                        <div className="orc-plan__row">
                            <span>Aporte</span>
                            <strong>
                                {moneyOrDash(aporteDone)}
                                <em> / {moneyOrDash(aporteMeta)}</em>
                            </strong>
                        </div>
                        <div
                            className="orc-plan__aporte-bar"
                            role="img"
                            aria-label={`Aporte realizado ${moneyOrDash(aporteDone)} de ${moneyOrDash(aporteMeta)}`}
                        >
                            <span style={{ width: `${aportePct}%` }} />
                        </div>

                        {payments.map((item) => (
                            <div
                                key={item.id}
                                className={`orc-plan__row orc-plan__row--${item.tone}${item.value > 0 ? '' : ' is-empty'}`}
                            >
                                <span>{item.label}</span>
                                <strong>{moneyOrDash(item.value)}</strong>
                            </div>
                        ))}
                    </div>
                </div>
            ) : (
                <p className="orc-block__hint">Nenhum mês para planejar ainda.</p>
            )}
        </section>
    );
}
