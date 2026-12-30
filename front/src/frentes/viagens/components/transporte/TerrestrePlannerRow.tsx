import {
    contractedBrl,
    estimatedBrl,
    groundTransportExpenseId,
    groundTransportScope
} from '@motor/viagens/ground-transport-planner.js';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import {
    formatGroundMoney,
    groundTransportDurationLabel,
    groundTransportKindIcon,
    groundTransportLabel,
    groundTransportOriginalEstimate,
    groundTransportStatusLabel
} from '../../domain/ground-transport';
import type { TripExpense, TripGroundTransport } from '../../types';
import { formatBRL } from '../../utils/map-utils';

type Props = {
    row: TripGroundTransport;
    destName: string | null;
    roteiroUses?: number;
    expenses: TripExpense[];
    selected?: boolean;
    onOpen: () => void;
};

function formatDay(iso?: string) {
    if (!iso) return null;
    const d = new Date(`${iso}T12:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

function statusIcon(status: string) {
    if (status === 'aguardando_vendas') return 'hourglass_top';
    if (status === 'reservado') return 'bookmark';
    if (status === 'comprado') return 'check_circle';
    return 'radio_button_unchecked';
}

export function TerrestrePlannerRow({
    row,
    destName,
    roteiroUses = 0,
    expenses,
    selected = false,
    onOpen
}: Props) {
    const from = (row.fromName ?? row.from_name ?? '').trim();
    const to = (row.toName ?? row.to_name ?? '').trim();
    const startIso = row.departedOn ?? row.departed_on;
    const start = formatDay(startIso);
    const end = formatDay(row.periodEndOn ?? row.period_end_on);
    const depart = (row.departTime ?? row.depart_time ?? '').trim();
    const arrive = (row.arriveTime ?? row.arrive_time ?? '').trim();
    const duration = groundTransportDurationLabel(depart, arrive);
    const estimated = estimatedBrl(row);
    const contracted = contractedBrl(row);
    const original = groundTransportOriginalEstimate(row);
    const expenseId = groundTransportExpenseId(row);
    const linked = expenseId ? expenses.find((expense) => expense.id === expenseId) : null;
    const scope = groundTransportScope(row);
    const title = groundTransportLabel(row);
    const amount = linked ? Number(linked.amount) || 0 : contracted || estimated;
    const status = row.status ?? 'previsto';
    const origin = from || destName || title;
    const destination = to || (scope === 'local' ? destName : null);
    const showRoute = Boolean(from || to);
    const peak = Math.max(estimated, contracted, amount, 1);

    return (
        <button
            type="button"
            className={`terrestre-leg terrestre-leg--${status}${selected ? ' is-selected' : ''}`}
            data-kind={row.kind ?? 'other'}
            onClick={onOpen}
            aria-pressed={selected}
        >
            <span className="terrestre-leg__top">
                <span className="terrestre-leg__date">
                    <strong>{start ? start.split(' ')[0] : '—'}</strong>
                    <em>{start ? start.split(' ').slice(1).join(' ') : 'sem data'}</em>
                </span>
                <span className="terrestre-leg__icon" aria-hidden>
                    <MaterialIcon name={groundTransportKindIcon(row.kind)} variant="app" opticalSize={24} filled />
                </span>
                <span className="terrestre-leg__status" title={groundTransportStatusLabel(status)}>
                    <MaterialIcon name={statusIcon(status)} variant="app" opticalSize={18} filled={status !== 'previsto'} />
                </span>
            </span>

            <span className="terrestre-leg__main">
                {showRoute ? (
                    <span className="terrestre-leg__route">
                        <strong>{origin}</strong>
                        <span className="terrestre-leg__arrow" aria-hidden>
                            <MaterialIcon name="arrow_forward" variant="app" opticalSize={18} />
                        </span>
                        <strong>{destination || '…'}</strong>
                    </span>
                ) : (
                    <span className="terrestre-leg__route">
                        <strong>{title}</strong>
                    </span>
                )}

                {depart || arrive ? (
                    <span className="terrestre-leg__timeline">
                        <em>{depart || '—'}</em>
                        <span className="terrestre-leg__track" aria-hidden>
                            {duration ? <i>{duration}</i> : null}
                        </span>
                        <em>{arrive || '—'}</em>
                    </span>
                ) : (
                    <span className="terrestre-leg__when">
                        {start && end ? `${start} → ${end}` : destName && !showRoute ? destName : start || destName || 'Sem horário'}
                    </span>
                )}

                <span className="terrestre-leg__bars" aria-hidden>
                    <span style={{ width: `${Math.max(8, (estimated / peak) * 100)}%` }} />
                    <span style={{ width: `${Math.max(contracted > 0 ? 8 : 0, (contracted / peak) * 100)}%` }} />
                </span>
            </span>

            <span className="terrestre-leg__side">
                <strong>{formatBRL(amount)}</strong>
                {original.currency !== 'BRL' ? (
                    <em>
                        {formatGroundMoney(original.grouped, original.currency)}
                    </em>
                ) : null}
                <span className="terrestre-leg__meta">
                    {linked ? (
                        <span className="terrestre-leg__paid" title="Vinculado a lançamento">
                            <MaterialIcon name="payments" variant="app" opticalSize={14} />
                        </span>
                    ) : null}
                    {roteiroUses > 0 ? (
                        <span className="terrestre-leg__roteiro" title="Usos no roteiro">
                            <MaterialIcon name="route" variant="app" opticalSize={14} />
                            {roteiroUses}
                        </span>
                    ) : null}
                </span>
            </span>
        </button>
    );
}
