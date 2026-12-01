import { useCallback, useEffect, useRef, useState } from 'react';
import type { GoogleAgendaKind } from '../api/googleCalendar';
import {
    disconnectGoogleCalendar,
    ensureGoogleExportCalendars,
    fetchGoogleCalendarAuthUrl,
    fetchGoogleCalendarEvents,
    fetchGoogleCalendarList,
    fetchGoogleCalendarStatus,
    saveGoogleCalendarAreaMappings,
    saveGoogleCalendarKindMappings,
    saveGoogleEventAgendaPrefs,
    saveGoogleEventKind,
    setGoogleExportByCategory,
    syncGoogleCalendar,
    type GoogleCalendarMeta,
    type GoogleCalendarStatus,
    type GoogleImportedEvent
} from '../api/googleCalendar';
import {
    clearGoogleCalendarSession,
    readGoogleCalendarSession,
    writeGoogleCalendarSession
} from '../domain/googleCalendarSessionCache';

type RefreshOpts = { connected?: boolean };

const sessionSeed = () => readGoogleCalendarSession();

export function useGoogleCalendar(enabled: boolean) {
    const seed = sessionSeed();
    const [status, setStatus] = useState<GoogleCalendarStatus | null>(seed?.status ?? null);
    const [events, setEvents] = useState<GoogleImportedEvent[]>(seed?.events ?? []);
    const [calendars, setCalendars] = useState<GoogleCalendarMeta[]>(seed?.calendars ?? []);
    const [calendarAreaMap, setCalendarAreaMap] = useState<Record<string, string>>(seed?.calendarAreaMap ?? {});
    const [calendarKindMap, setCalendarKindMap] = useState<Record<string, GoogleAgendaKind>>(
        seed?.calendarKindMap ?? {}
    );
    const [eventCategoryOverrides, setEventCategoryOverrides] = useState<Record<string, string>>(
        seed?.eventCategoryOverrides ?? {}
    );
    const [eventPriorityOverrides, setEventPriorityOverrides] = useState<Record<string, string>>(
        seed?.eventPriorityOverrides ?? {}
    );
    const [eventKindOverrides, setEventKindOverrides] = useState<Record<string, GoogleAgendaKind>>(
        seed?.eventKindOverrides ?? {}
    );
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [syncSummary, setSyncSummary] = useState<string | null>(null);

    const statusRef = useRef<GoogleCalendarStatus | null>(seed?.status ?? null);
    const eventsFetchGen = useRef(0);
    const calendarsFetchGen = useRef(0);
    const connectedRef = useRef<boolean | null>(null);
    const refreshAgendaInFlight = useRef<Promise<void> | null>(null);
    const mountAgendaFetched = useRef(false);

    useEffect(() => {
        statusRef.current = status;
    }, [status]);

    useEffect(() => {
        writeGoogleCalendarSession({
            status,
            events,
            calendars,
            calendarAreaMap,
            calendarKindMap,
            eventCategoryOverrides,
            eventPriorityOverrides,
            eventKindOverrides
        });
    }, [
        status,
        events,
        calendars,
        calendarAreaMap,
        calendarKindMap,
        eventCategoryOverrides,
        eventPriorityOverrides,
        eventKindOverrides
    ]);

    const isConnected = useCallback((opts?: RefreshOpts) => {
        if (opts?.connected === true) return true;
        if (opts?.connected === false) return false;
        return Boolean(statusRef.current?.connected);
    }, []);

    const clearGoogleAgendaState = useCallback(() => {
        setEvents([]);
        setCalendars([]);
        setCalendarAreaMap({});
        setCalendarKindMap({});
        setEventCategoryOverrides({});
        setEventPriorityOverrides({});
        setEventKindOverrides({});
        clearGoogleCalendarSession();
        mountAgendaFetched.current = false;
    }, []);

    const refreshStatus = useCallback(async () => {
        try {
            const s = await fetchGoogleCalendarStatus();
            setStatus(s);
            statusRef.current = s;
            setError(null);
            return s;
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Erro ao ler integração');
            return statusRef.current;
        }
    }, []);

    const refreshEvents = useCallback(async (opts?: RefreshOpts) => {
        if (!isConnected(opts)) return;
        const gen = ++eventsFetchGen.current;
        try {
            const res = await fetchGoogleCalendarEvents();
            if (gen !== eventsFetchGen.current) return;
            setEvents(res.events ?? []);
            setEventCategoryOverrides(res.eventCategoryOverrides ?? {});
            setEventPriorityOverrides(res.eventPriorityOverrides ?? {});
            setEventKindOverrides(res.eventKindOverrides ?? {});
            if (res.calendarKindMap) setCalendarKindMap(res.calendarKindMap);
            setError(null);
        } catch (e) {
            if (gen !== eventsFetchGen.current) return;
            setError(e instanceof Error ? e.message : 'Erro ao carregar eventos Google');
        }
    }, [isConnected]);

    const refreshCalendars = useCallback(async (opts?: RefreshOpts) => {
        if (!isConnected(opts)) return;
        const gen = ++calendarsFetchGen.current;
        try {
            const res = await fetchGoogleCalendarList();
            if (gen !== calendarsFetchGen.current) return;
            setCalendars(res.calendars ?? []);
            setCalendarAreaMap(res.mappings ?? {});
            if (res.calendarKinds) setCalendarKindMap(res.calendarKinds);
        } catch (e) {
            if (gen !== calendarsFetchGen.current) return;
            setError(e instanceof Error ? e.message : 'Erro ao listar calendários Google');
        }
    }, [isConnected]);

    const refreshConnectedAgenda = useCallback(
        async (opts?: RefreshOpts) => {
            if (!isConnected(opts)) return;
            if (refreshAgendaInFlight.current) {
                await refreshAgendaInFlight.current;
                return;
            }
            const run = Promise.all([
                refreshEvents({ connected: true }),
                refreshCalendars({ connected: true })
            ]).then(() => undefined);
            refreshAgendaInFlight.current = run;
            try {
                await run;
            } finally {
                if (refreshAgendaInFlight.current === run) refreshAgendaInFlight.current = null;
            }
        },
        [isConnected, refreshCalendars, refreshEvents]
    );

    useEffect(() => {
        if (!enabled) return;
        void refreshStatus();
    }, [enabled, refreshStatus]);

    const statusConnected = status?.connected ?? false;
    const statusReady = status !== null;

    useEffect(() => {
        if (!enabled || !statusReady) return;
        const connected = statusConnected;
        const prev = connectedRef.current;
        connectedRef.current = connected;
        if (!connected) {
            if (prev) clearGoogleAgendaState();
            mountAgendaFetched.current = false;
            return;
        }
        const shouldFetch = prev !== true || !mountAgendaFetched.current;
        if (shouldFetch) {
            mountAgendaFetched.current = true;
            void refreshConnectedAgenda({ connected: true });
        }
    }, [enabled, statusReady, statusConnected, clearGoogleAgendaState, refreshConnectedAgenda]);

    useEffect(() => {
        if (!enabled) return;
        const onVisible = () => {
            if (document.visibilityState !== 'visible') return;
            if (!statusRef.current?.connected) return;
            void refreshConnectedAgenda({ connected: true });
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [enabled, refreshConnectedAgenda]);

    const connect = useCallback(async () => {
        setBusy(true);
        setError(null);
        try {
            const { url } = await fetchGoogleCalendarAuthUrl();
            window.location.assign(url);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Não foi possível iniciar o login Google');
        } finally {
            setBusy(false);
        }
    }, []);

    const disconnect = useCallback(async () => {
        setBusy(true);
        setError(null);
        try {
            await disconnectGoogleCalendar();
            clearGoogleAgendaState();
            await refreshStatus();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Erro ao desconectar');
        } finally {
            setBusy(false);
        }
    }, [clearGoogleAgendaState, refreshStatus]);

    const syncNow = useCallback(async () => {
        setBusy(true);
        setError(null);
        setSyncSummary(null);
        try {
            const result = await syncGoogleCalendar();
            const s = await refreshStatus();
            if (s?.connected) {
                await refreshConnectedAgenda({ connected: true });
            }
            if (result.exported != null) {
                const fail = result.exportFailed ?? 0;
                const n = result.exportCandidates ?? result.exported ?? 0;
                setSyncSummary(
                    fail > 0
                        ? `${result.exported} enviada(s) ao Google; ${fail} falha(s). Ative o calendário «Meu Mundo» no app Google e navegue até o mês do prazo.`
                        : n === 0
                          ? 'Nada com data para exportar — coloque prazo ou início nas tarefas e sincronize de novo.'
                          : `${result.exported ?? 0} de ${n} item(ns) no Google (tarefas, projetos, viagens). Ative «Meu Mundo» na lista de calendários e vá até o mês da data.`
                );
            }
        } catch (e) {
            const msg = e instanceof Error ? e.message : 'Erro ao sincronizar';
            setError(/rate limit|quota/i.test(msg) ? 'Google limitou pedidos — aguarde ~1 min e toque em Sincronizar de novo.' : msg);
        } finally {
            setBusy(false);
        }
    }, [refreshConnectedAgenda, refreshStatus]);

    const setCalendarArea = useCallback(async (calendarId: string, categoryId: string | null) => {
        setBusy(true);
        setError(null);
        try {
            const res = await saveGoogleCalendarAreaMappings({ [calendarId]: categoryId });
            setCalendarAreaMap(res.mappings ?? {});
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Erro ao salvar área do calendário');
        } finally {
            setBusy(false);
        }
    }, []);

    const setCalendarKind = useCallback(async (calendarId: string, kind: GoogleAgendaKind | 'auto') => {
        setBusy(true);
        setError(null);
        try {
            const res = await saveGoogleCalendarKindMappings({ [calendarId]: kind === 'auto' ? '' : kind });
            setCalendarKindMap(res.calendarKinds ?? {});
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Erro ao salvar tipo do calendário');
        } finally {
            setBusy(false);
        }
    }, []);

    const setEventAgendaPrefs = useCallback(
        async (
            calendarId: string,
            googleEventId: string,
            prefs: { categoryId?: string | null; priority?: string | null }
        ) => {
            setBusy(true);
            setError(null);
            try {
                const res = await saveGoogleEventAgendaPrefs(calendarId, googleEventId, prefs);
                setEventCategoryOverrides(res.eventCategoryOverrides ?? {});
                setEventPriorityOverrides(res.eventPriorityOverrides ?? {});
            } catch (e) {
                setError(e instanceof Error ? e.message : 'Erro ao salvar evento');
            } finally {
                setBusy(false);
            }
        },
        []
    );

    const setEventKind = useCallback(
        async (calendarId: string, googleEventId: string, agendaKind: GoogleAgendaKind | null) => {
            setBusy(true);
            setError(null);
            try {
                const res = await saveGoogleEventKind(calendarId, googleEventId, agendaKind);
                setEventKindOverrides(res.eventKindOverrides ?? {});
            } catch (e) {
                setError(e instanceof Error ? e.message : 'Erro ao salvar tipo do evento');
            } finally {
                setBusy(false);
            }
        },
        []
    );

    const setExportByCategory = useCallback(
        async (enabled: boolean) => {
            setBusy(true);
            setError(null);
            try {
                const res = await setGoogleExportByCategory(enabled);
                const s = await refreshStatus();
                if (enabled) {
                    const created = await ensureGoogleExportCalendars();
                    setStatus((prev) =>
                        prev
                            ? {
                                  ...prev,
                                  exportByCategory: res.exportByCategory,
                                  categoryExportCalendars: created.categoryExportCalendars
                              }
                            : prev
                    );
                    if (s?.connected) await refreshConnectedAgenda({ connected: true });
                } else {
                    setStatus((prev) => (prev ? { ...prev, exportByCategory: res.exportByCategory } : prev));
                }
            } catch (e) {
                setError(e instanceof Error ? e.message : 'Erro ao configurar exportação');
            } finally {
                setBusy(false);
            }
        },
        [refreshConnectedAgenda, refreshStatus]
    );

    const ensureExportCalendars = useCallback(async () => {
        setBusy(true);
        setError(null);
        try {
            const res = await ensureGoogleExportCalendars();
            setStatus((prev) =>
                prev
                    ? { ...prev, categoryExportCalendars: res.categoryExportCalendars }
                    : prev
            );
            const s = await refreshStatus();
            if (s?.connected) await refreshConnectedAgenda({ connected: true });
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Erro ao criar calendários no Google');
        } finally {
            setBusy(false);
        }
    }, [refreshConnectedAgenda, refreshStatus]);

    return {
        status,
        events,
        calendars,
        calendarAreaMap,
        calendarKindMap,
        eventCategoryOverrides,
        eventPriorityOverrides,
        eventKindOverrides,
        busy,
        error,
        syncSummary,
        connect,
        disconnect,
        syncNow,
        refreshStatus,
        refreshEvents,
        refreshCalendars,
        refreshConnectedAgenda,
        setCalendarArea,
        setCalendarKind,
        setEventAgendaPrefs,
        setEventKind,
        setExportByCategory,
        ensureExportCalendars
    };
}