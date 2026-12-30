import { formatBRL } from '../../utils/map-utils';
import { OrcamentoSliceDonut } from './OrcamentoSliceDonut';
import type { buildOrcamentoSnapshot } from './orcamento-model';

type Snap = ReturnType<typeof buildOrcamentoSnapshot>;

type Props = {
    snap: Snap;
};

export function OrcamentoAccumulation({ snap }: Props) {
    return (
        <article className="orc-block orc-block--goal" aria-labelledby="orc-goal-title">
            <header className="orc-block__head">
                <div>
                    <h3 id="orc-goal-title" className="orc-block__title">
                        Meta de acumulação
                    </h3>
                </div>
            </header>
            <OrcamentoSliceDonut
                variant="goal"
                ariaLabel="Progresso do cofrinho em direção à meta"
                title="Meta de acumulação"
                total={snap.accumulation.meta}
                idleLabel="Meta"
                idleValue={formatBRL(snap.accumulation.meta)}
                idleHint={`${snap.accumulationPct}% acumulado`}
                slices={[
                    {
                        key: 'used',
                        label: 'Usado na viagem',
                        value: snap.accumulation.usadoViagem,
                        color: 'color-mix(in srgb, var(--v-ouro) 92%, var(--v-janela))'
                    },
                    {
                        key: 'saved',
                        label: 'Saldo disponível',
                        value: snap.accumulation.saldoDisponivel,
                        color: 'color-mix(in srgb, var(--v-turquesa) 92%, transparent)'
                    },
                    {
                        key: 'still',
                        label: 'Falta juntar',
                        value: snap.accumulation.faltaJuntar,
                        color: 'color-mix(in srgb, var(--v-turquesa) 30%, transparent)'
                    }
                ]}
            />
            <div className="orc-support">
                <div className="orc-support__item">
                    <span className="orc-support__label">Acumulado</span>
                    <strong className="orc-support__value">{formatBRL(snap.accumulation.acumulado)}</strong>
                </div>
            </div>
        </article>
    );
}
