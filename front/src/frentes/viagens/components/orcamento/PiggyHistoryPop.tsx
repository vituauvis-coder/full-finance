import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { DeleteIcon } from '../../../../components/icons/DeleteIcon';
import { formatBRL } from '../../utils/map-utils';
import type { TripFinanceMovementLine } from '../../types';
import type { PiggyDeposit } from './orcamento-model';
import { buildPiggyHistoryEntries } from './piggyHistoryEntries';
import { personInitials } from './personInitials';

type Props = {
    deposits: PiggyDeposit[];
    rendimento?: number;
    retiradas?: TripFinanceMovementLine[];
    onClose: () => void;
    onDelete: (id: string) => void;
};

function formatDepositDate(key?: string) {
    if (!key?.trim()) return '—';
    const d = new Date(`${key.trim().slice(0, 10)}T12:00:00`);
    if (Number.isNaN(d.getTime())) return key;
    const parts = new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        year: '2-digit'
    }).formatToParts(d);
    const day = parts.find((p) => p.type === 'day')?.value ?? '';
    const month = parts.find((p) => p.type === 'month')?.value ?? '';
    const year = parts.find((p) => p.type === 'year')?.value ?? '';
    if (!day || !month || !year) return '—';
    return `${day}/${month}/${year}`;
}

export function PiggyHistoryPop({ deposits, rendimento = 0, retiradas = [], onClose, onDelete }: Props) {
    const entries = buildPiggyHistoryEntries(deposits, retiradas);

    return (
        <div className="orc-pop-overlay" role="presentation" onClick={onClose}>
            <div className="orc-pop orc-pop--history" role="dialog" aria-labelledby="orc-hist-title" onClick={(e) => e.stopPropagation()}>
                <header className="orc-pop__head">
                    <h2 id="orc-hist-title">Movimentos do cofrinho</h2>
                    <button type="button" className="orc-pop__close" onClick={onClose} aria-label="Fechar">
                        <MaterialIcon name="close" variant="app" opticalSize={18} />
                    </button>
                </header>
                {rendimento > 0 ? (
                    <p className="orc-pop__empty">Rendimento acumulado {formatBRL(rendimento)}</p>
                ) : null}
                {entries.length === 0 ? (
                    <p className="orc-pop__empty">Nenhum movimento registrado ainda.</p>
                ) : (
                    <ul className="orc-pop__list" aria-label="Aportes e retiradas do cofrinho">
                        {entries.map((entry) => {
                            const retirada = entry.kind === 'retirada';
                            return (
                                <li
                                    key={`${entry.kind}-${entry.id}`}
                                    className={`orc-pop__row orc-pop__row--${entry.kind}`}
                                >
                                    <span className="orc-pop__when">
                                        {entry.kind === 'aporte' && entry.authorName ? (
                                            <span
                                                className="orc-pop__author"
                                                title={`Aporte por ${entry.authorName}`}
                                                aria-hidden
                                            >
                                                {personInitials(entry.authorName)}
                                            </span>
                                        ) : null}
                                        <time
                                            className="orc-pop__date"
                                            dateTime={entry.date || undefined}
                                            title={
                                                entry.kind === 'aporte' && entry.authorName
                                                    ? `Aporte por ${entry.authorName}`
                                                    : undefined
                                            }
                                        >
                                            {formatDepositDate(entry.date)}
                                        </time>
                                    </span>
                                    <span className="orc-pop__meta">
                                        <span className="orc-pop__kind">{retirada ? 'Retirada' : 'Aporte'}</span>
                                        {retirada ? <span className="orc-pop__desc">{entry.description}</span> : null}
                                    </span>
                                    <strong>
                                        {retirada ? '−' : '+'}
                                        {formatBRL(entry.amount)}
                                    </strong>
                                    {entry.kind === 'aporte' ? (
                                        <button
                                            type="button"
                                            className="orc-pop__del"
                                            aria-label="Excluir aporte"
                                            onClick={() => onDelete(entry.id)}
                                        >
                                            <DeleteIcon size="sm" />
                                        </button>
                                    ) : (
                                        <span className="orc-pop__del-spacer" aria-hidden />
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </div>
    );
}
