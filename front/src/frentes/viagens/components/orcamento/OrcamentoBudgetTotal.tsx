import { formatBRL } from '../../utils/map-utils';
import { OrcamentoSliceDonut } from './OrcamentoSliceDonut';
import type { buildOrcamentoSnapshot } from './orcamento-model';

type Snap = ReturnType<typeof buildOrcamentoSnapshot>;

export function OrcamentoBudgetTotal({ snap }: { snap: Snap }) {
    return (
        <article className="orc-block orc-block--budget" aria-labelledby="orc-budget-title">
            <header className="orc-block__head">
                <div>
                    <h3 id="orc-budget-title" className="orc-block__title">
                        Orçamento total
                    </h3>
                </div>
            </header>
            <OrcamentoSliceDonut
                variant="budget"
                ariaLabel="Composição do orçamento total"
                title="Orçamento total"
                total={snap.totalCaps}
                idleLabel="Orçamento"
                idleValue={formatBRL(snap.totalCaps)}
                idleHint={`Disponível ${formatBRL(snap.availableToSpend)}`}
                slices={[
                    {
                        key: 'paid',
                        label: 'Pago',
                        value: snap.paidTotal,
                        color: 'color-mix(in srgb, var(--v-turquesa) 92%, var(--v-janela))'
                    },
                    {
                        key: 'topay',
                        label: 'A pagar',
                        value: snap.toPayTotal,
                        color: 'color-mix(in srgb, var(--v-ouro) 92%, var(--v-janela))'
                    },
                    {
                        key: 'free',
                        label: 'Disponível',
                        value: snap.availableToSpend,
                        color: 'color-mix(in srgb, var(--v-tinta) 28%, transparent)'
                    }
                ]}
            />
            <div className="orc-support">
                <div className="orc-support__item">
                    <span className="orc-support__label">Comprometido</span>
                    <strong className="orc-support__value">{formatBRL(snap.spentTotal)}</strong>
                </div>
            </div>
        </article>
    );
}
