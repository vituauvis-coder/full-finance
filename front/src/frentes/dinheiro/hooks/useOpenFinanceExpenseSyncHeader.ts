import { useCallback, useEffect, useRef, useState } from 'react';
import { useMovementListFilters } from '../context/MovementListFiltersContext';
import { fetchOpenFinanceStatus, syncOpenFinanceExpenses } from '../api/openFinance';
import { isMonthCivilPeriod } from '../../../lib/period';
import { playPingSound } from '../../../app/uiSounds';

type Options = {
    period: string;
    year: number;
    monthIndex: number;
    onSynced: () => Promise<void>;
};

/** Botão «Sincronizar» no header de Saídas — só se Open Finance estiver ligado a alguma conta sua. */
export function useOpenFinanceExpenseSyncHeader({ period, year, monthIndex, onSynced }: Options) {
    const ctx = useMovementListFilters();
    const setHeaderSyncAction = ctx?.setHeaderSyncAction;
    const [canSync, setCanSync] = useState(false);
    const [busy, setBusy] = useState(false);
    const onSyncedRef = useRef(onSynced);
    onSyncedRef.current = onSynced;

    useEffect(() => {
        let cancelled = false;
        fetchOpenFinanceStatus()
            .then((s) => {
                if (!cancelled) setCanSync(Boolean(s.canSync));
            })
            .catch(() => {
                if (!cancelled) setCanSync(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const runSync = useCallback(async () => {
        if (!isMonthCivilPeriod(period) || monthIndex < 0) return;
        setBusy(true);
        try {
            const result = await syncOpenFinanceExpenses(year, monthIndex);
            await onSyncedRef.current();
            if ((result.created ?? 0) > 0) playPingSound();
        } catch (e) {
            const msg = e instanceof Error ? e.message : 'Não foi possível sincronizar';
            window.alert(msg);
        } finally {
            setBusy(false);
        }
    }, [period, year, monthIndex]);

    const monthSelected = isMonthCivilPeriod(period) && monthIndex >= 0;
    const title = monthSelected
        ? 'Sincronizar saídas do banco (Open Finance) neste mês'
        : 'Selecione um mês para sincronizar com o banco';

    useEffect(() => {
        if (!setHeaderSyncAction) return;
        if (!canSync) {
            setHeaderSyncAction(null);
            return () => setHeaderSyncAction(null);
        }
        setHeaderSyncAction({
            id: 'open-finance-sync-expenses-btn',
            title,
            busy,
            onClick: () => {
                if (!monthSelected || busy) return;
                void runSync();
            }
        });
        return () => setHeaderSyncAction(null);
    }, [setHeaderSyncAction, canSync, title, busy, monthSelected, runSync]);
}