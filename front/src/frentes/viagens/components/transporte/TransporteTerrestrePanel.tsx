import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MutableRefObject } from 'react';
import { groundTransportExpenseId, groundTransportScope } from '@motor/viagens/ground-transport-planner.js';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { groundTransportRoteiroStats, newGroundTransport, normalizeGroundTransports } from '../../domain/ground-transport';
import type { TaxFxQuotes } from '../../api/trips';
import type {
    TripDestination,
    TripExpense,
    TripFinanceMovementLine,
    TripGroundTransport,
    TripGroundTransportScope,
    TripPayload,
    TripTravelerIdentity
} from '../../types';
import type { TripDraft } from '../ViagemFicha';
import { TerrestrePlannerRow } from './TerrestrePlannerRow';
import { TerrestreResumo } from './TerrestreResumo';
import { TransporteTerrestreEditorModal } from './TransporteTerrestreEditorModal';

type Props = {
    draft: TripDraft;
    payload: TripPayload;
    destinations: TripDestination[];
    expenses?: TripExpense[];
    travelers?: TripTravelerIdentity[];
    financeMovements?: TripFinanceMovementLine[];
    quotes?: TaxFxQuotes | null;
    onChange: (mutate: TripGroundTransport[] | ((prev: TripGroundTransport[]) => TripGroundTransport[])) => void;
    registerAddRef?: MutableRefObject<(() => void) | null>;
    showResumo?: boolean;
};

type EditorState = {
    item: TripGroundTransport;
    isNew: boolean;
};

type BoardFilter = 'todos' | 'intercity' | 'local' | 'legacy';

function sortByDate(a: TripGroundTransport, b: TripGroundTransport) {
    const da = a.departedOn ?? a.departed_on ?? '9999-99-99';
    const db = b.departedOn ?? b.departed_on ?? '9999-99-99';
    return da.localeCompare(db);
}

export function TransporteTerrestrePanel({
    draft,
    payload,
    destinations,
    expenses = payload.expenses ?? [],
    travelers = payload.tripIdentity?.travelers ?? payload.trip_identity?.travelers ?? [],
    financeMovements = [],
    quotes = null,
    onChange,
    registerAddRef,
    showResumo = false
}: Props) {
    const rows = useMemo(() => normalizeGroundTransports(payload), [payload]);
    const [editor, setEditor] = useState<EditorState | null>(null);
    const [filter, setFilter] = useState<BoardFilter>('todos');

    const destOptions = useMemo(
        () => destinations.map((d) => ({ id: d.id, label: d.name })),
        [destinations]
    );
    const destLabel = useMemo(() => new Map(destOptions.map((d) => [d.id, d.label])), [destOptions]);
    const roteiroStatsById = useMemo(() => {
        const map = new Map<string, ReturnType<typeof groundTransportRoteiroStats>>();
        for (const row of rows) {
            map.set(row.id, groundTransportRoteiroStats(payload, row.id));
        }
        return map;
    }, [payload, rows]);

    const occupiedExpenseIds = useMemo(() => {
        const currentId = editor?.item.id;
        return rows
            .filter((row) => row.id !== currentId)
            .map((row) => groundTransportExpenseId(row))
            .filter((id): id is string => Boolean(id));
    }, [editor?.item.id, rows]);

    const defaultDestId = destinations.find((d) => d.isPrincipal)?.id ?? destinations[0]?.id ?? null;
    const passengerHint = Math.max(1, travelers.length || 1);

    const intercity = rows.filter((row) => groundTransportScope(row) === 'intercity').sort(sortByDate);
    const local = rows.filter((row) => groundTransportScope(row) === 'local').sort(sortByDate);
    const legacy = rows.filter((row) => groundTransportScope(row) == null);
    const visible =
        filter === 'intercity'
            ? intercity
            : filter === 'local'
              ? local
              : filter === 'legacy'
                ? legacy
                : [...intercity, ...local, ...legacy].sort(sortByDate);

    function persist(mutate: TripGroundTransport[] | ((prev: TripGroundTransport[]) => TripGroundTransport[])) {
        onChange(mutate);
    }

    const openNew = useCallback(
        (scope: TripGroundTransportScope = 'intercity') => {
            const row = newGroundTransport({
                tripDestinationId: defaultDestId,
                scope,
                passengers: passengerHint,
                kind: scope === 'local' ? 'rideshare' : 'train',
                amountMode: scope === 'local' ? 'total' : 'individual'
            });
            setEditor({ item: row, isNew: true });
        },
        [defaultDestId, passengerHint]
    );

    useEffect(() => {
        if (!registerAddRef) return;
        registerAddRef.current = () => openNew('intercity');
        return () => {
            if (registerAddRef.current) registerAddRef.current = null;
        };
    }, [registerAddRef, openNew]);

    function saveRow(next: TripGroundTransport) {
        const expenseId = groundTransportExpenseId(next);
        const taken = rows.some(
            (row) => row.id !== next.id && groundTransportExpenseId(row) === expenseId
        );
        if (expenseId && taken) return;
        persist((prev) => {
            if (editor?.isNew) return [...prev, next];
            return prev.map((row) => (row.id === next.id ? next : row));
        });
        setEditor(null);
    }

    function removeEditing() {
        if (!editor) return;
        if (!editor.isNew) {
            persist((prev) => prev.filter((row) => row.id !== editor.item.id));
        }
        setEditor(null);
    }

    const filters: { id: BoardFilter; label: string; count: number; icon: string }[] = [
        { id: 'todos', label: 'Todos', count: rows.length, icon: 'apps' },
        { id: 'intercity', label: 'Trechos', count: intercity.length, icon: 'train' },
        { id: 'local', label: 'Local', count: local.length, icon: 'subway' },
        { id: 'legacy', label: 'Preservados', count: legacy.length, icon: 'inventory_2' }
    ];

    return (
        <>
            {showResumo ? <TerrestreResumo draft={draft} financeMovements={financeMovements} /> : null}

            <div className="terrestre-workspace">
                <section className="terrestre-board" aria-label="Deslocamentos">
                    <header className="terrestre-board__toolbar">
                        <div className="terrestre-board__filters" role="tablist" aria-label="Filtrar deslocamentos">
                            {filters
                                .filter((item) => item.id !== 'legacy' || item.count > 0)
                                .map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={filter === item.id}
                                        className={`terrestre-board__filter${filter === item.id ? ' is-on' : ''}`}
                                        onClick={() => setFilter(item.id)}
                                    >
                                        <MaterialIcon name={item.icon} variant="app" opticalSize={16} />
                                        <span>{item.label}</span>
                                        <em>{item.count}</em>
                                    </button>
                                ))}
                        </div>
                        <div className="terrestre-board__adds">
                            <button type="button" className="terrestre-board__add" onClick={() => openNew('intercity')}>
                                <MaterialIcon name="add" variant="app" opticalSize={18} />
                                Trecho
                            </button>
                            <button type="button" className="terrestre-board__add" onClick={() => openNew('local')}>
                                <MaterialIcon name="add" variant="app" opticalSize={18} />
                                Local
                            </button>
                        </div>
                    </header>

                    {visible.length === 0 ? (
                        <div className="terrestre-plan-empty">
                            <MaterialIcon name="route" variant="app" opticalSize={22} />
                            <span>Nada neste filtro</span>
                        </div>
                    ) : (
                        <ol className="terrestre-gallery">
                            {visible.map((row) => {
                                const dest = row.tripDestinationId ?? row.trip_destination_id;
                                const destName = dest ? destLabel.get(dest) ?? null : null;
                                const stats = roteiroStatsById.get(row.id) ?? { uses: 0, totalAmount: 0 };
                                return (
                                    <li key={row.id}>
                                        <TerrestrePlannerRow
                                            row={row}
                                            destName={destName}
                                            roteiroUses={stats.uses}
                                            expenses={expenses}
                                            selected={editor?.item.id === row.id}
                                            onOpen={() => setEditor({ item: structuredClone(row), isNew: false })}
                                        />
                                    </li>
                                );
                            })}
                        </ol>
                    )}
                </section>

                {editor ? (
                    <TransporteTerrestreEditorModal
                        open
                        item={editor.item}
                        destOptions={destOptions}
                        expenses={expenses}
                        occupiedExpenseIds={occupiedExpenseIds}
                        travelers={travelers}
                        quotes={quotes}
                        onCancel={() => setEditor(null)}
                        onSave={saveRow}
                        onDelete={removeEditing}
                    />
                ) : null}
            </div>

        </>
    );
}
