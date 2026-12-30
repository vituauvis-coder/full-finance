import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { groundTransportExpenseId, groundTransportScope } from '@motor/viagens/ground-transport-planner.js';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import {
    GROUND_TRANSPORT_KINDS,
    GROUND_TRANSPORT_STATUSES,
    formatGroundMoney,
    groundTransportDurationLabel,
    groundTransportFormProfile,
    groundTransportLabel,
    groundTransportOriginalEstimate
} from '../../domain/ground-transport';
import type { TaxFxQuotes } from '../../api/trips';
import type {
    TripExpense,
    TripGroundAmountMode,
    TripGroundFxSource,
    TripGroundTransport,
    TripGroundTransportKind,
    TripGroundTransportScope,
    TripGroundTransportStatus,
    TripTravelerIdentity
} from '../../types';
import { formatBRL } from '../../utils/map-utils';

type DestOpt = { id: string; label: string };

type Props = {
    open: boolean;
    item: TripGroundTransport | null;
    destOptions: DestOpt[];
    expenses: TripExpense[];
    occupiedExpenseIds: string[];
    travelers: TripTravelerIdentity[];
    quotes: TaxFxQuotes | null;
    onCancel: () => void;
    onSave: (next: TripGroundTransport) => void;
    onDelete: () => void;
    embedded?: boolean;
};

const CURRENCIES = ['BRL', 'CNY', 'EUR', 'USD', 'GBP', 'JPY'];

export function TransporteTerrestreEditorModal({
    open,
    item,
    destOptions,
    expenses,
    occupiedExpenseIds,
    travelers,
    quotes,
    onCancel,
    onSave,
    onDelete,
    embedded = false
}: Props) {
    const firstField = useRef<HTMLInputElement>(null);
    const [draft, setDraft] = useState<TripGroundTransport | null>(item);
    const [linkError, setLinkError] = useState<string | null>(null);

    useEffect(() => {
        if (!open || !item) {
            setDraft(null);
            setLinkError(null);
            return;
        }
        setDraft(structuredClone(item));
        setLinkError(null);
    }, [open, item]);

    useEffect(() => {
        if (!open) return;
        const t = window.setTimeout(() => firstField.current?.focus(), 80);
        return () => window.clearTimeout(t);
    }, [open, item?.id]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onCancel();
        };
        document.addEventListener('keydown', onKey);
        const prev = document.body.style.overflow;
        if (!embedded) document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = prev;
        };
    }, [open, onCancel, embedded]);

    if (!open || !item || !draft) return null;

    const current = draft;
    const scope = groundTransportScope(current);
    const destId = current.tripDestinationId ?? current.trip_destination_id ?? '';
    const currency = (current.currency ?? 'BRL').toUpperCase();
    const fxSource = (current.fxSource ?? current.fx_source ?? 'manual') as TripGroundFxSource;
    const amountMode = (current.amountMode ?? current.amount_mode ?? 'total') as TripGroundAmountMode;
    const estimated =
        current.estimatedAmount ?? current.estimated_amount ?? (current.amount != null ? current.amount : 0);
    const contracted = current.contractedAmount ?? current.contracted_amount ?? '';
    const expenseId = groundTransportExpenseId(current) ?? '';
    const occupied = new Set(occupiedExpenseIds);
    const transportExpenses = expenses.filter((expense) => {
        if (expense.customCategoryId || expense.category !== 'transporte') return false;
        if (expense.id === expenseId) return true;
        return !occupied.has(expense.id);
    });
    const travelerCount = travelers.length;
    const referenceRate = currency === 'BRL' ? 1 : quotes?.rates?.[currency];
    const profile = groundTransportFormProfile(current.kind, scope);
    const original = groundTransportOriginalEstimate(current);
    const duration = groundTransportDurationLabel(
        current.departTime ?? current.depart_time,
        current.arriveTime ?? current.arrive_time
    );

    function patch(partial: Partial<TripGroundTransport>) {
        setDraft((prev) => (prev ? { ...prev, ...partial } : prev));
        setLinkError(null);
    }

    function applyReferenceFx() {
        if (currency === 'BRL') {
            patch({ fxRate: 1, fxSource: 'reference', fxAsOf: quotes?.asOf ?? null });
            return;
        }
        if (!referenceRate) return;
        patch({
            fxRate: referenceRate,
            fxSource: 'reference',
            fxAsOf: quotes?.asOf ?? null
        });
    }

    function save() {
        if (!draft) return;
        const nextExpenseId = groundTransportExpenseId(draft);
        if (nextExpenseId && occupied.has(nextExpenseId) && nextExpenseId !== (groundTransportExpenseId(item) ?? '')) {
            setLinkError('Este lançamento já está vinculado a outro deslocamento.');
            return;
        }
        onSave(draft);
    }

    const panel = (
            <div
                className={`voos-editor voos-editor--voo terrestre-modal-panel${embedded ? ' terrestre-modal-panel--embedded' : ''}`}
                role="dialog"
                aria-modal={embedded ? undefined : true}
                aria-labelledby="terrestre-modal-title"
                onClick={(e) => e.stopPropagation()}
            >
                <header className="voos-editor__head">
                    <div className="voos-editor__identity">
                        <p className="pontos-kicker">
                            {scope === 'local' ? 'Transporte local' : scope === 'intercity' ? 'Trecho entre cidades' : 'Registro preservado'}
                        </p>
                        <h2 id="terrestre-modal-title">{groundTransportLabel(current)}</h2>
                    </div>
                    <div className="voos-editor__head-actions">
                        <button type="button" className="voos-icon-btn voos-icon-btn--coral" onClick={onDelete} title="Apagar">
                            <MaterialIcon name="delete" variant="app" opticalSize={20} />
                        </button>
                        <button type="button" className="voos-icon-btn" onClick={onCancel} title="Fechar" aria-label="Fechar">
                            <MaterialIcon name="close" variant="app" opticalSize={20} />
                        </button>
                    </div>
                </header>

                <div className="voos-editor__body terrestre-modal-panel__body">
                    <section className="terrestre-modal__section">
                        <p className="terrestre-modal__section-label">Tipo</p>
                        <div className="terrestre-modal__kinds" role="radiogroup" aria-label="Tipo de transporte">
                            {GROUND_TRANSPORT_KINDS.map((k) => {
                                const on = (current.kind ?? 'other') === k.id;
                                return (
                                    <button
                                        key={k.id}
                                        type="button"
                                        role="radio"
                                        aria-checked={on}
                                        className={`terrestre-modal__kind${on ? ' is-on' : ''}`}
                                        onClick={() => patch({ kind: k.id as TripGroundTransportKind })}
                                    >
                                        <MaterialIcon name={k.icon} variant="app" filled={on} opticalSize={20} />
                                        <span>{k.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <div className="terrestre-modal__grid terrestre-modal__grid--3">
                        <label className="voos-field terrestre-modal__span-2">
                            <span>Nome</span>
                            <input
                                ref={firstField}
                                className="viagens-field"
                                value={current.title ?? ''}
                                placeholder="Ex.: G123 · DiDi"
                                onChange={(e) => patch({ title: e.target.value })}
                            />
                        </label>
                        <label className="voos-field">
                            <span>Status</span>
                            <select
                                className="viagens-field"
                                value={current.status ?? 'previsto'}
                                onChange={(e) => patch({ status: e.target.value as TripGroundTransportStatus })}
                            >
                                {GROUND_TRANSPORT_STATUSES.map((status) => (
                                    <option key={status.id} value={status.id}>
                                        {status.id === 'aguardando_vendas' ? 'Aguardando vendas' : status.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="voos-field">
                            <span>Seção</span>
                            <select
                                className="viagens-field"
                                value={scope ?? ''}
                                onChange={(e) =>
                                    patch({
                                        scope: (e.target.value || null) as TripGroundTransportScope | null
                                    })
                                }
                            >
                                <option value="">Preservado</option>
                                <option value="intercity">Entre cidades</option>
                                <option value="local">Local</option>
                            </select>
                        </label>
                        <label className="voos-field">
                            <span>Cidade</span>
                            <select
                                className="viagens-field"
                                value={destId}
                                onChange={(e) => patch({ tripDestinationId: e.target.value || null })}
                            >
                                <option value="">Selecionar…</option>
                                {destOptions.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="voos-field">
                            <span>Passageiros</span>
                            <div className="terrestre-modal__pax">
                                <input
                                    type="number"
                                    min={1}
                                    className="viagens-field"
                                    value={current.passengers ?? 1}
                                    onChange={(e) => patch({ passengers: Math.max(1, Number(e.target.value) || 1) })}
                                />
                                {travelerCount > 0 ? (
                                    <button
                                        type="button"
                                        className="terrestre-modal__chip"
                                        title={`Usar ${travelerCount} viajante${travelerCount === 1 ? '' : 's'} da viagem`}
                                        onClick={() => patch({ passengers: travelerCount })}
                                    >
                                        {travelerCount}
                                    </button>
                                ) : null}
                            </div>
                        </label>
                    </div>

                    {profile.showRoute ? (
                        <div className="terrestre-modal__route-row">
                            <label className="voos-field">
                                <span>{profile.routeFromLabel}</span>
                                <input
                                    className="viagens-field"
                                    value={current.fromName ?? current.from_name ?? ''}
                                    placeholder="Cidade, estação…"
                                    onChange={(e) => patch({ fromName: e.target.value })}
                                />
                            </label>
                            <span className="terrestre-modal__route-arrow" aria-hidden>
                                <MaterialIcon name="arrow_forward" variant="app" opticalSize={20} />
                            </span>
                            <label className="voos-field">
                                <span>{profile.routeToLabel}</span>
                                <input
                                    className="viagens-field"
                                    value={current.toName ?? current.to_name ?? ''}
                                    placeholder="Cidade, estação…"
                                    onChange={(e) => patch({ toName: e.target.value })}
                                />
                            </label>
                        </div>
                    ) : null}

                    <div className="terrestre-modal__grid terrestre-modal__grid--4">
                        <label className="voos-field">
                            <span>{profile.dateLabel}</span>
                            <input
                                type="date"
                                className="viagens-field"
                                value={current.departedOn ?? current.departed_on ?? ''}
                                onChange={(e) => patch({ departedOn: e.target.value })}
                            />
                        </label>
                        {profile.showPeriodEnd ? (
                            <label className="voos-field">
                                <span>Fim</span>
                                <input
                                    type="date"
                                    className="viagens-field"
                                    value={current.periodEndOn ?? current.period_end_on ?? ''}
                                    onChange={(e) => patch({ periodEndOn: e.target.value })}
                                />
                            </label>
                        ) : null}
                        {profile.showTimes ? (
                            <>
                                <label className="voos-field">
                                    <span>Partida</span>
                                    <input
                                        type="time"
                                        className="viagens-field"
                                        value={current.departTime ?? current.depart_time ?? ''}
                                        onChange={(e) => patch({ departTime: e.target.value })}
                                    />
                                </label>
                                <label className="voos-field">
                                    <span>Chegada</span>
                                    <input
                                        type="time"
                                        className="viagens-field"
                                        value={current.arriveTime ?? current.arrive_time ?? ''}
                                        onChange={(e) => patch({ arriveTime: e.target.value })}
                                    />
                                </label>
                            </>
                        ) : null}
                        {profile.showClass ? (
                            <label className="voos-field">
                                <span>Classe</span>
                                <input
                                    className="viagens-field"
                                    value={current.travelClass ?? current.travel_class ?? ''}
                                    placeholder="2ª classe"
                                    onChange={(e) => patch({ travelClass: e.target.value })}
                                />
                            </label>
                        ) : null}
                        {duration ? (
                            <p className="terrestre-modal__duration" aria-live="polite">
                                {duration}
                            </p>
                        ) : null}
                    </div>

                    <div className="terrestre-modal__grid terrestre-modal__grid--4">
                        <label className="voos-field">
                            <span>Moeda</span>
                            <select
                                className="viagens-field"
                                value={currency}
                                onChange={(e) => {
                                    const next = e.target.value;
                                    patch({
                                        currency: next,
                                        fxRate: next === 'BRL' ? 1 : current.fxRate,
                                        fxSource: next === 'BRL' ? 'manual' : fxSource
                                    });
                                }}
                            >
                                {CURRENCIES.map((code) => (
                                    <option key={code} value={code}>
                                        {code}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="voos-field">
                            <span>Estimado</span>
                            <input
                                type="number"
                                min={0}
                                step="0.01"
                                className="viagens-field terrestre-modal__money"
                                value={estimated ?? 0}
                                onChange={(e) => patch({ estimatedAmount: Number(e.target.value) || 0 })}
                            />
                        </label>
                        <label className="voos-field">
                            <span>Base</span>
                            <select
                                className="viagens-field"
                                value={amountMode}
                                onChange={(e) => patch({ amountMode: e.target.value as TripGroundAmountMode })}
                            >
                                <option value="total">Grupo</option>
                                <option value="individual">Por pessoa</option>
                            </select>
                        </label>
                        <label className="voos-field">
                            <span>Contratado</span>
                            <input
                                type="number"
                                min={0}
                                step="0.01"
                                className="viagens-field terrestre-modal__money"
                                value={contracted}
                                placeholder="—"
                                onChange={(e) =>
                                    patch({
                                        contractedAmount: e.target.value === '' ? null : Number(e.target.value) || 0,
                                        contractedCurrency: current.contractedCurrency ?? currency,
                                        contractedFxRate: current.contractedFxRate ?? current.fxRate ?? 1
                                    })
                                }
                            />
                        </label>
                    </div>

                    {currency !== 'BRL' ? (
                        <div className="terrestre-modal__grid terrestre-modal__grid--3">
                            <label className="voos-field">
                                <span>Câmbio</span>
                                <input
                                    type="number"
                                    min={0}
                                    step="0.0001"
                                    className="viagens-field terrestre-modal__money"
                                    value={current.fxRate ?? current.fx_rate ?? ''}
                                    onChange={(e) =>
                                        patch({
                                            fxRate: Number(e.target.value) || 0,
                                            fxSource: 'manual'
                                        })
                                    }
                                />
                            </label>
                            <div className="voos-field">
                                <span>Fonte</span>
                                <div className="terrestre-modal__fx-actions">
                                    <button
                                        type="button"
                                        className={`terrestre-modal__chip${fxSource === 'manual' ? ' is-on' : ''}`}
                                        onClick={() => patch({ fxSource: 'manual' })}
                                    >
                                        Manual
                                    </button>
                                    <button
                                        type="button"
                                        className={`terrestre-modal__chip${fxSource === 'reference' ? ' is-on' : ''}`}
                                        onClick={applyReferenceFx}
                                        disabled={!referenceRate}
                                    >
                                        Referência
                                    </button>
                                </div>
                            </div>
                            <p className="terrestre-modal__equiv">
                                {formatGroundMoney(original.grouped, original.currency)}
                                {' · '}
                                {formatBRL(original.brl)}
                            </p>
                        </div>
                    ) : original.mode === 'individual' ? (
                        <p className="terrestre-modal__equiv">{formatBRL(original.brl)} no grupo</p>
                    ) : null}

                    <details className="terrestre-modal__more" open={Boolean(linkError) || Boolean(expenseId)}>
                        <summary>Complementares</summary>
                        <div className="terrestre-modal__grid terrestre-modal__grid--2">
                            <label className="voos-field">
                                <span>Lançamento</span>
                                <select
                                    className="viagens-field"
                                    value={expenseId}
                                    onChange={(e) =>
                                        patch({
                                            expenseId: e.target.value || null,
                                            status: e.target.value ? 'comprado' : current.status
                                        })
                                    }
                                >
                                    <option value="">Sem vínculo</option>
                                    {transportExpenses.map((expense) => (
                                        <option key={expense.id} value={expense.id}>
                                            {(expense.description || 'Lançamento').trim()} · {formatBRL(Number(expense.amount) || 0)}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="voos-field">
                                <span>Link</span>
                                <input
                                    className="viagens-field"
                                    value={current.bookingURL ?? current.booking_url ?? ''}
                                    placeholder="https://"
                                    onChange={(e) => patch({ bookingURL: e.target.value })}
                                />
                            </label>
                        </div>
                        {linkError ? <p className="terrestre-modal__error">{linkError}</p> : null}
                        <label className="voos-field">
                            <span>Observações</span>
                            <textarea
                                className="viagens-field terrestre-modal__notes"
                                rows={2}
                                value={current.notes ?? ''}
                                placeholder="Assento, voucher…"
                                onChange={(e) => patch({ notes: e.target.value })}
                            />
                        </label>
                    </details>
                </div>

                <footer className="voos-editor__foot">
                    <button type="button" className="viagens-btn viagens-btn--ghost" onClick={onCancel}>
                        Cancelar
                    </button>
                    <button type="button" className="viagens-btn viagens-btn--primary" onClick={save}>
                        Concluir
                    </button>
                </footer>
            </div>
    );

    if (embedded) return panel;

    const overlay = (
        <div
            className="voos-overlay terrestre-modal-overlay"
            role="presentation"
            onClick={(e) => {
                if (e.target === e.currentTarget) onCancel();
            }}
        >
            {panel}
        </div>
    );

    if (typeof document === 'undefined') return overlay;
    const host = document.getElementById('viagens-page') ?? document.body;
    return createPortal(overlay, host);
}
