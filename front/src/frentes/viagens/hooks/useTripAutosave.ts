import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchTrip, saveTrip } from '../api/trips';
import type { Trip, TripCofrinhoMeta, TripExpense, TripFinanceMovementLine } from '../types';
import { tripToDraft, type TripDraft } from '../components/ViagemFicha';
import { alignDraftDatesToChosenScenario } from '../domain/tripResumoStats';
import { readTripWorkspaceCache, writeTripWorkspaceCache } from '../domain/tripWorkspaceCache';

const FINANCE_REFRESH_EVENT = 'finance:data-changed';

function mergePayload(server: Trip['payload'], draft: Trip['payload']): Trip['payload'] {
    return { ...server, ...draft };
}

/** Após sync no servidor, preserva campos locais mas traz financeExpenseId da resposta. */
function mergeTripExpensesAfterSave(serverList: TripExpense[] | undefined, localList: TripExpense[] | undefined) {
    const saved = serverList ?? [];
    const local = localList ?? [];
    const localById = new Map(local.map((e) => [e.id, e]));
    if (saved.length === 0) return local;
    return saved.map((se) => {
        const lo = localById.get(se.id);
        if (!lo) return se;
        return {
            ...lo,
            financeExpenseId: se.financeExpenseId ?? se.finance_expense_id ?? lo.financeExpenseId,
            finance_expense_id: se.finance_expense_id ?? se.financeExpenseId ?? lo.finance_expense_id,
            accountId: se.accountId ?? se.account_id ?? lo.accountId,
            account_id: se.account_id ?? se.accountId ?? lo.account_id
        };
    });
}

export function useTripAutosave(tripId: string | undefined) {
    const cached = tripId ? readTripWorkspaceCache(tripId) : null;
    const [trip, setTrip] = useState<Trip | null>(cached?.trip ?? null);
    const [draft, setDraft] = useState<TripDraft | null>(cached?.draft ?? null);
    const [scenarioWinnerId, setScenarioWinnerId] = useState<string | null>(cached?.scenarioWinnerId ?? null);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [loading, setLoading] = useState(Boolean(tripId) && !cached);
    const [financeMovements, setFinanceMovements] = useState<TripFinanceMovementLine[]>(cached?.financeMovements ?? []);
    const [tripCofrinhoMeta, setTripCofrinhoMeta] = useState<TripCofrinhoMeta | null>(cached?.tripCofrinhoMeta ?? null);
    const latestDraft = useRef<TripDraft | null>(cached?.draft ?? null);
    const serverPayload = useRef<Trip['payload']>(cached?.serverPayload ?? {});
    const [dirty, setDirty] = useState(false);
    const [saveTick, setSaveTick] = useState(0);

    const load = useCallback(async () => {
        if (!tripId) return;
        const warm = readTripWorkspaceCache(tripId);
        if (!warm) setLoading(true);
        try {
            setError(null);
            const data = await fetchTrip(tripId);
            let loaded = tripToDraft(data.trip);
            const aligned = alignDraftDatesToChosenScenario(loaded);
            if (aligned) loaded = aligned;
            const tripRow = aligned
                ? {
                      ...data.trip,
                      startsOn: loaded.startsOn || null,
                      endsOn: loaded.endsOn || null
                  }
                : data.trip;
            setTrip(tripRow);
            setDraft(loaded);
            latestDraft.current = loaded;
            serverPayload.current = data.trip.payload ?? {};
            setScenarioWinnerId(data.scenarioWinnerId ?? null);
            setFinanceMovements(data.financeMovements?.lines ?? []);
            setTripCofrinhoMeta(data.financeMovements?.cofrinho ?? null);
            if (aligned) {
                setDirty(true);
                setSaveTick((n) => n + 1);
            } else {
                setDirty(false);
            }
            writeTripWorkspaceCache(tripId, {
                trip: tripRow,
                draft: loaded,
                scenarioWinnerId: data.scenarioWinnerId ?? null,
                financeMovements: data.financeMovements?.lines ?? [],
                tripCofrinhoMeta: data.financeMovements?.cofrinho ?? null,
                serverPayload: data.trip.payload ?? {}
            });
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Viagem não encontrada');
        } finally {
            setLoading(false);
        }
    }, [tripId]);

    useEffect(() => {
        if (!tripId) {
            setLoading(false);
            return;
        }
        const warm = readTripWorkspaceCache(tripId);
        if (warm) {
            setTrip(warm.trip);
            setDraft(warm.draft);
            setScenarioWinnerId(warm.scenarioWinnerId);
            setFinanceMovements(warm.financeMovements);
            setTripCofrinhoMeta(warm.tripCofrinhoMeta);
            latestDraft.current = warm.draft;
            serverPayload.current = warm.serverPayload;
            setLoading(false);
        } else {
            setTrip(null);
            setDraft(null);
            setScenarioWinnerId(null);
            setFinanceMovements([]);
            setTripCofrinhoMeta(null);
            latestDraft.current = null;
            serverPayload.current = {};
            setLoading(true);
        }
    }, [tripId]);

    useEffect(() => {
        void load();
    }, [load]);

    const refreshFinanceOnly = useCallback(async () => {
        if (!tripId) return;
        try {
            const data = await fetchTrip(tripId);
            setFinanceMovements(data.financeMovements?.lines ?? []);
            setTripCofrinhoMeta(data.financeMovements?.cofrinho ?? null);
            setScenarioWinnerId(data.scenarioWinnerId ?? null);
            const serverExpenses = data.trip.payload?.expenses ?? [];
            const prev = latestDraft.current;
            if (prev) {
                const local = prev.payload.expenses ?? [];
                const localIds = new Set(local.map((e) => e.id));
                const missing = serverExpenses.filter((e) => e.id && !localIds.has(e.id));
                if (missing.length > 0) {
                    const next = {
                        ...prev,
                        payload: { ...prev.payload, expenses: [...local, ...missing] }
                    };
                    latestDraft.current = next;
                    setDraft(next);
                }
            }
            if (data.trip.payload) {
                serverPayload.current = {
                    ...serverPayload.current,
                    ...data.trip.payload,
                    expenses: latestDraft.current?.payload.expenses ?? serverExpenses
                };
            }
        } catch {
            /* outras abas atualizaram Dinheiro — não recarregar rascunho da ficha */
        }
    }, [tripId]);

    useEffect(() => {
        if (!tripId) return;
        const onFinanceChanged = () => {
            void refreshFinanceOnly();
        };
        window.addEventListener(FINANCE_REFRESH_EVENT, onFinanceChanged);
        return () => window.removeEventListener(FINANCE_REFRESH_EVENT, onFinanceChanged);
    }, [tripId, refreshFinanceOnly]);

    const persist = useCallback(
        async (draft: TripDraft) => {
            if (!tripId || !trip) return;
            setSaving(true);
            setSaveError(null);
            try {
                const payload = mergePayload(serverPayload.current, draft.payload);
                const savedResponse = await saveTrip(tripId, {
                    title: draft.title,
                    startsOn: draft.startsOn || null,
                    endsOn: draft.endsOn || null,
                    statusOverride: draft.statusOverride || null,
                    budgetCaps: draft.budgetCaps,
                    payload
                });
                const saved = savedResponse.trip;
                const syncWarnings = savedResponse.financeSyncWarnings ?? [];
                serverPayload.current = saved.payload ?? payload;
                const savedDraft = tripToDraft(saved);
                if (syncWarnings.length > 0) {
                    setSaveError(
                        syncWarnings.map((w) => w.message).filter(Boolean).join(' · ') ||
                            'Alguns gastos não foram espelhados no Dinheiro'
                    );
                }
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent(FINANCE_REFRESH_EVENT));
                }
                setDraft((prev) => {
                    const base = latestDraft.current ?? prev ?? savedDraft;
                    const mergedExpenses = mergeTripExpensesAfterSave(
                        savedDraft.payload.expenses,
                        base.payload.expenses
                    );
                    const next: TripDraft = {
                        ...base,
                        title: saved.title ?? base.title,
                        startsOn: saved.startsOn ?? base.startsOn ?? '',
                        endsOn: saved.endsOn ?? base.endsOn ?? '',
                        statusOverride: saved.statusOverride ?? base.statusOverride ?? '',
                        budgetCaps: { ...(saved.budgetCaps ?? {}), ...(base.budgetCaps ?? {}) },
                        payload: {
                            ...savedDraft.payload,
                            ...base.payload,
                            expenses: mergedExpenses
                        }
                    };
                    latestDraft.current = next;
                    return next;
                });
                setTrip(saved);
                setDirty(false);
                if (latestDraft.current) {
                    writeTripWorkspaceCache(tripId, {
                        trip: saved,
                        draft: latestDraft.current,
                        scenarioWinnerId,
                        financeMovements,
                        tripCofrinhoMeta,
                        serverPayload: saved.payload ?? serverPayload.current
                    });
                }
            } catch (e) {
                setSaveError(e instanceof Error ? e.message : 'Falha ao salvar');
            } finally {
                setSaving(false);
            }
        },
        [trip, tripId, scenarioWinnerId, financeMovements, tripCofrinhoMeta]
    );

    useEffect(() => {
        if (!dirty) return;
        const t = setTimeout(() => {
            if (latestDraft.current) void persist(latestDraft.current);
        }, 1200);
        return () => clearTimeout(t);
    }, [dirty, saveTick, persist]);

    const onDraftChange = useCallback((next: TripDraft) => {
        latestDraft.current = next;
        setDraft(next);
        setTrip((t) => {
            if (!t) return t;
            const row = {
                ...t,
                title: next.title,
                startsOn: next.startsOn || null,
                endsOn: next.endsOn || null,
                statusOverride: next.statusOverride || null,
                budgetCaps: { ...next.budgetCaps },
                payload: next.payload
            };
            if (tripId) {
                writeTripWorkspaceCache(tripId, {
                    trip: row,
                    draft: next,
                    scenarioWinnerId,
                    financeMovements,
                    tripCofrinhoMeta,
                    serverPayload: serverPayload.current
                });
            }
            return row;
        });
        setDirty(true);
        setSaveTick((n) => n + 1);
    }, [tripId, scenarioWinnerId, financeMovements, tripCofrinhoMeta]);

    const saveNow = useCallback(
        async (draft: TripDraft) => {
            latestDraft.current = draft;
            await persist(draft);
        },
        [persist]
    );

    const flushSave = useCallback(async () => {
        if (!latestDraft.current) return;
        await persist(latestDraft.current);
    }, [persist]);

    return {
        trip,
        draft,
        scenarioWinnerId,
        financeMovements,
        tripCofrinhoMeta,
        loading,
        error,
        saveError,
        saving,
        onDraftChange,
        saveNow,
        flushSave,
        reload: load
    };
}