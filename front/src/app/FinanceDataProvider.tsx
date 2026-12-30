import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
    dedupeExpensesByTripExpenseId,
    preferredFinanceIdFromTripOutflows
} from '@motor/dinheiro/dedupe-household-trip-expenses.js';
import { apiFetch } from '../lib/http';
import { normalizeFinanceAccounts } from '../lib/normalizeAccounts';
import { PROFILE_UPDATED_EVENT } from '../lib/profileEvents';
import type { FinanceData, LifeProjectRow, LifeTaskRow } from '../lib/types/finance';
import { applyCofrinhoAporteSourceDescriptions } from '../frentes/dinheiro/domain/cofrinhoInflowEvents';
import type { CofrinhoApplication } from '../frentes/dinheiro/domain/cofrinhoAggregations';
import { applyScreenAccentsFromProfile } from './screenAccents';
import { invalidateFluxBalanceSeriesCache } from '../frentes/dashboard/domain/fluxBalanceSeriesCacheCore';
import { invalidateNotificationsReadCache } from '../frentes/notifications/notificationsReadCacheCore';
import { invalidatePresentationReadCache } from '../frentes/presentation/presentationReadCache';

function normalizeLifeTaskRow(t: LifeTaskRow): LifeTaskRow {
    return {
        ...t,
        startDate: t.startDate ? String(t.startDate).slice(0, 10) : t.startDate ?? null,
        dueDate: t.dueDate ? String(t.dueDate).slice(0, 10) : t.dueDate ?? null,
        subtasks: Array.isArray(t.subtasks) ? t.subtasks : []
    };
}

function normalizeLifeProjectRow(p: LifeProjectRow): LifeProjectRow {
    return {
        ...p,
        startDate: p.startDate ? String(p.startDate).slice(0, 10) : p.startDate ?? null,
        dueDate: p.dueDate ? String(p.dueDate).slice(0, 10) : p.dueDate ?? null,
        tags: Array.isArray(p.tags) ? p.tags : [],
        members: Array.isArray(p.members) ? p.members : [],
        taskCountsByColumn:
            p.taskCountsByColumn && typeof p.taskCountsByColumn === 'object' ? p.taskCountsByColumn : {}
    };
}

type LifeDataPayload = Pick<
    FinanceData,
    'userLifeTasks' | 'userLifeTaskCategories' | 'userLifeProjects' | 'userLifeProjectTags'
>;

type Ctx = {
    loading: boolean;
    loadingLife: boolean;
    error: string | null;
    data: FinanceData | null;
    refresh: () => Promise<void>;
    patchUserLifeTask: (task: LifeTaskRow) => void;
    patchUserLifeProject: (project: LifeProjectRow) => void;
    removeUserLifeProject: (projectId: string) => void;
};

const FinanceDataContext = createContext<Ctx | null>(null);

const EMPTY: FinanceData = {
    userProfile: null,
    userAccounts: [],
    userExpenses: [],
    userGains: [],
    cofrinhoBuckets: [],
    cofrinhoApplications: [],
    cofrinhoBucketGoals: [],
    cofrinhoMonthlyBalances: [],
    cofrinhoTripPayloadOutflows: [],
    userDebts: [],
    userDebtUpdates: [],
    expenseSplitRequests: { incoming: [], outgoing: [] },
    userNotifications: [],
    household: null,
    householdMembers: [],
    userGoals: [],
    userLifeTasks: [],
    userLifeTaskCategories: [],
    userLifeProjects: [],
    userLifeProjectTags: []
};

function normalizeFinancePayload(raw: FinanceData): FinanceData {
    const tripOutflows = raw.cofrinhoTripPayloadOutflows ?? [];
    const preferredTripExpenseFinanceIds = preferredFinanceIdFromTripOutflows(tripOutflows);
    return {
        ...EMPTY,
        ...raw,
        userAccounts: normalizeFinanceAccounts(raw.userAccounts),
        userExpenses: applyCofrinhoAporteSourceDescriptions(
            dedupeExpensesByTripExpenseId(raw.userExpenses ?? [], preferredTripExpenseFinanceIds),
            (raw.cofrinhoApplications ?? []) as CofrinhoApplication[]
        ),
        userGains: raw.userGains ?? [],
        expenseSplitRequests: raw.expenseSplitRequests ?? { incoming: [], outgoing: [] },
        cofrinhoTripPayloadOutflows: raw.cofrinhoTripPayloadOutflows ?? [],
        userGoals: [],
        userLifeTasks: (raw.userLifeTasks ?? []).map((t) => normalizeLifeTaskRow(t)),
        userLifeTaskCategories: (raw.userLifeTaskCategories ?? []).map((c) => ({
            ...c,
            sortOrder: Number(c.sortOrder) || 0
        })),
        userLifeProjects: (raw.userLifeProjects ?? []).map((p) => normalizeLifeProjectRow(p)),
        userLifeProjectTags: raw.userLifeProjectTags ?? []
    };
}

function mergeLifePayload(prev: FinanceData, life: LifeDataPayload): FinanceData {
    return {
        ...prev,
        userLifeTasks: (life.userLifeTasks ?? []).map((t) => normalizeLifeTaskRow(t)),
        userLifeTaskCategories: (life.userLifeTaskCategories ?? []).map((c) => ({
            ...c,
            sortOrder: Number(c.sortOrder) || 0
        })),
        userLifeProjects: (life.userLifeProjects ?? []).map((p) => normalizeLifeProjectRow(p)),
        userLifeProjectTags: life.userLifeProjectTags ?? []
    };
}

export function FinanceDataProvider({ children }: { children: ReactNode }) {
    const [loading, setLoading] = useState(true);
    const [loadingLife, setLoadingLife] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [data, setData] = useState<FinanceData | null>(null);

    const refresh = useCallback(async () => {
        invalidateFluxBalanceSeriesCache();
        invalidateNotificationsReadCache();
        invalidatePresentationReadCache();
        try {
            setError(null);
            const core = await apiFetch<FinanceData>('/api/data/core');
            setData(normalizeFinancePayload(core));
            setLoading(false);
            setLoadingLife(true);
            try {
                const life = await apiFetch<LifeDataPayload>('/api/data/life');
                setData((prev) => (prev ? mergeLifePayload(prev, life) : prev));
            } catch (lifeErr) {
                console.error('GET /api/data/life', lifeErr);
            } finally {
                setLoadingLife(false);
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Erro ao carregar dados');
            setLoading(false);
            setLoadingLife(false);
        }
    }, []);

    const patchUserLifeTask = useCallback((task: LifeTaskRow) => {
        const row = normalizeLifeTaskRow(task);
        setData((prev) => {
            if (!prev) return prev;
            const i = prev.userLifeTasks.findIndex((t) => t.id === row.id);
            const userLifeTasks =
                i >= 0
                    ? prev.userLifeTasks.map((t, idx) => (idx === i ? { ...t, ...row } : t))
                    : [...prev.userLifeTasks, row];
            return { ...prev, userLifeTasks };
        });
    }, []);

    const patchUserLifeProject = useCallback((project: LifeProjectRow) => {
        const row = normalizeLifeProjectRow(project);
        setData((prev) => {
            if (!prev) return prev;
            const i = prev.userLifeProjects.findIndex((p) => p.id === row.id);
            const userLifeProjects =
                i >= 0
                    ? prev.userLifeProjects.map((p, idx) => (idx === i ? { ...p, ...row } : p))
                    : [...prev.userLifeProjects, row];
            return { ...prev, userLifeProjects };
        });
    }, []);

    const removeUserLifeProject = useCallback((projectId: string) => {
        const id = String(projectId).trim();
        if (!id) return;
        setData((prev) => {
            if (!prev) return prev;
            const userLifeProjects = prev.userLifeProjects.filter((p) => p.id !== id);
            if (userLifeProjects.length === prev.userLifeProjects.length) return prev;
            const userLifeTasks = prev.userLifeTasks.map((t) =>
                t.projectId === id ? { ...t, projectId: null, projectBoardStatus: null } : t
            );
            return { ...prev, userLifeProjects, userLifeTasks };
        });
    }, []);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    useEffect(() => {
        const onFinanceChanged = () => {
            void refresh();
        };
        window.addEventListener('finance:data-changed', onFinanceChanged);
        return () => window.removeEventListener('finance:data-changed', onFinanceChanged);
    }, [refresh]);

    useEffect(() => {
        applyScreenAccentsFromProfile(data?.userProfile);
    }, [data?.userProfile]);

    useEffect(() => {
        const syncFromProfileEvent = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            if (detail && typeof detail === 'object') {
                applyScreenAccentsFromProfile(detail);
                return;
            }
            applyScreenAccentsFromProfile(data?.userProfile);
        };
        const syncOnTheme = () => {
            applyScreenAccentsFromProfile(data?.userProfile);
        };
        window.addEventListener(PROFILE_UPDATED_EVENT, syncFromProfileEvent);
        window.addEventListener('meumundo-themechange', syncOnTheme);
        return () => {
            window.removeEventListener(PROFILE_UPDATED_EVENT, syncFromProfileEvent);
            window.removeEventListener('meumundo-themechange', syncOnTheme);
        };
    }, [data?.userProfile]);

    const value = useMemo(
        () => ({
            loading,
            loadingLife,
            error,
            data,
            refresh,
            patchUserLifeTask,
            patchUserLifeProject,
            removeUserLifeProject
        }),
        [loading, loadingLife, error, data, refresh, patchUserLifeTask, patchUserLifeProject, removeUserLifeProject]
    );

    return <FinanceDataContext.Provider value={value}>{children}</FinanceDataContext.Provider>;
}

export function useFinanceData() {
    const ctx = useContext(FinanceDataContext);
    if (!ctx) throw new Error('useFinanceData outside FinanceDataProvider');
    return ctx;
}