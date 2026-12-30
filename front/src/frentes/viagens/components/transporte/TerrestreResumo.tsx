import { useState } from 'react';
import { groundTransportPlannerSnapshot } from '@motor/viagens/ground-transport-planner.js';
import { formatBRL } from '../../utils/map-utils';
import type { TripDraft } from '../ViagemFicha';
import type { TripFinanceMovementLine } from '../../types';

type Props = {
    draft: TripDraft;
    financeMovements?: TripFinanceMovementLine[];
};

type FocusId = 'estimado' | 'contratado' | 'pago' | 'aberto';

function share(value: number, base: number) {
    if (!(base > 0)) return 0;
    return Math.max(0, Math.min(100, (value / base) * 100));
}

export function TerrestreResumo({ draft, financeMovements = [] }: Props) {
    const snap = groundTransportPlannerSnapshot({
        payload: draft.payload,
        budgetCaps: draft.budgetCaps,
        financeMovements
    });
    const [hover, setHover] = useState<FocusId | null>(null);
    const [pinned, setPinned] = useState<FocusId | null>(null);
    const focus = hover ?? pinned;
    const over = snap.cap > 0 && snap.projected > snap.cap;
    const scale = Math.max(snap.cap, snap.projected, 1);
    const paidW = share(snap.paid, scale);
    const committedOpen = Math.max(0, snap.committed - snap.paid);
    const committedW = share(committedOpen, scale);
    const uncoveredW = share(snap.uncovered, scale);
    const used = paidW + committedW + uncoveredW;

    return (
        <section className="terrestre-resumo" aria-label="Resumo financeiro dos deslocamentos">
            <article className={`terrestre-resumo__orcamento${over ? ' is-over' : ''}${focus ? ` is-focus-${focus}` : ''}`}>
                <header className="terrestre-resumo__block-head">
                    <h2>Resumo financeiro</h2>
                </header>

                <div className="terrestre-resumo__stage" onMouseLeave={() => setHover(null)}>
                    <div className="terrestre-resumo__hero">
                        <div>
                            <span>Margem projetada</span>
                            <strong className={over ? 'is-over' : undefined}>
                                {snap.cap > 0 ? formatBRL(snap.margin) : '—'}
                            </strong>
                        </div>
                        <div className="terrestre-resumo__hero-side">
                            <span>Teto</span>
                            <strong>{snap.cap > 0 ? formatBRL(snap.cap) : '—'}</strong>
                        </div>
                    </div>

                    <div
                        className="terrestre-resumo__meter"
                        role="img"
                        aria-label={`Pago ${formatBRL(snap.paid)}, comprometido em aberto ${formatBRL(committedOpen)}, estimativas ${formatBRL(snap.uncovered)}`}
                    >
                        <button
                            type="button"
                            className="is-paid"
                            style={{ width: `${paidW}%` }}
                            aria-label={`Pago ${formatBRL(snap.paid)}`}
                            onMouseEnter={() => setHover('pago')}
                            onFocus={() => setHover('pago')}
                            onClick={() => setPinned((prev) => (prev === 'pago' ? null : 'pago'))}
                        />
                        <button
                            type="button"
                            className="is-committed"
                            style={{ width: `${committedW}%` }}
                            aria-label={`Comprometido em aberto ${formatBRL(committedOpen)}`}
                            onMouseEnter={() => setHover('contratado')}
                            onFocus={() => setHover('contratado')}
                            onClick={() => setPinned((prev) => (prev === 'contratado' ? null : 'contratado'))}
                        />
                        <button
                            type="button"
                            className="is-open"
                            style={{ width: `${uncoveredW}%` }}
                            aria-label={`Em aberto ${formatBRL(snap.uncovered)}`}
                            onMouseEnter={() => setHover('aberto')}
                            onFocus={() => setHover('aberto')}
                            onClick={() => setPinned((prev) => (prev === 'aberto' ? null : 'aberto'))}
                        />
                        <span className="is-free" style={{ width: `${Math.max(0, 100 - used)}%` }} />
                    </div>

                    <div className="terrestre-resumo__pills" role="tablist" aria-label="Camadas do orçamento">
                        <Pill
                            id="estimado"
                            label="Estimado"
                            value={snap.estimated}
                            active={focus === 'estimado'}
                            pinned={pinned === 'estimado'}
                            onHover={setHover}
                            onPin={setPinned}
                        />
                        <Pill
                            id="contratado"
                            label="Contratado"
                            value={snap.contracted}
                            active={focus === 'contratado'}
                            pinned={pinned === 'contratado'}
                            onHover={setHover}
                            onPin={setPinned}
                        />
                        <Pill
                            id="pago"
                            label="Pago"
                            value={snap.paid}
                            active={focus === 'pago'}
                            pinned={pinned === 'pago'}
                            onHover={setHover}
                            onPin={setPinned}
                        />
                        <Pill
                            id="aberto"
                            label="Em aberto"
                            value={snap.uncovered}
                            active={focus === 'aberto'}
                            pinned={pinned === 'aberto'}
                            onHover={setHover}
                            onPin={setPinned}
                        />
                    </div>
                </div>
            </article>
        </section>
    );
}

function Pill({
    id,
    label,
    value,
    active,
    pinned,
    onHover,
    onPin
}: {
    id: FocusId;
    label: string;
    value: number;
    active: boolean;
    pinned: boolean;
    onHover: (id: FocusId | null) => void;
    onPin: (id: FocusId | null | ((prev: FocusId | null) => FocusId | null)) => void;
}) {
    return (
        <button
            type="button"
            role="tab"
            aria-selected={pinned}
            className={`terrestre-resumo__pill terrestre-resumo__pill--${id}${active ? ' is-on' : ''}`}
            onMouseEnter={() => onHover(id)}
            onFocus={() => onHover(id)}
            onClick={() => onPin((prev) => (prev === id ? null : id))}
        >
            <i aria-hidden />
            <span>{label}</span>
            <strong>{formatBRL(value)}</strong>
        </button>
    );
}
