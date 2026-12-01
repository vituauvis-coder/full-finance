import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export type TarefasHeaderWorkspace = {
    onRefresh: () => void;
    onManageAreas?: () => void;
};

type Ctx = {
    requestNewTask: () => void;
    registerOpenCreate: (fn: () => void) => void;
    workspace: TarefasHeaderWorkspace | null;
    registerWorkspace: (ws: TarefasHeaderWorkspace | null) => void;
};

const TarefasHeaderSlotContext = createContext<Ctx | null>(null);

export function TarefasHeaderSlotProvider({ children }: { children: ReactNode }) {
    const openCreateRef = useRef<() => void>(() => {});
    const [workspace, setWorkspace] = useState<TarefasHeaderWorkspace | null>(null);

    const registerOpenCreate = useCallback((fn: () => void) => {
        openCreateRef.current = fn;
    }, []);

    const requestNewTask = useCallback(() => {
        openCreateRef.current();
    }, []);

    const registerWorkspace = useCallback((ws: TarefasHeaderWorkspace | null) => {
        setWorkspace(ws);
    }, []);

    const value = useMemo(
        () => ({ requestNewTask, registerOpenCreate, workspace, registerWorkspace }),
        [requestNewTask, registerOpenCreate, workspace, registerWorkspace]
    );

    return <TarefasHeaderSlotContext.Provider value={value}>{children}</TarefasHeaderSlotContext.Provider>;
}

export function useTarefasRequestNewTask() {
    const ctx = useContext(TarefasHeaderSlotContext);
    return ctx?.requestNewTask ?? (() => {});
}

export function useTarefasHeaderWorkspace() {
    const ctx = useContext(TarefasHeaderSlotContext);
    return ctx?.workspace ?? null;
}

export function useTarefasHeaderRegistration(onAdd: () => void) {
    const ctx = useContext(TarefasHeaderSlotContext);
    const onAddRef = useRef(onAdd);
    onAddRef.current = onAdd;

    useEffect(() => {
        if (!ctx) return;
        ctx.registerOpenCreate(() => onAddRef.current());
        return () => ctx.registerOpenCreate(() => {});
    }, [ctx]);
}

export function useTarefasHeaderWorkspaceRegistration(workspace: TarefasHeaderWorkspace | null) {
    const ctx = useContext(TarefasHeaderSlotContext);

    useEffect(() => {
        if (!ctx) return;
        ctx.registerWorkspace(workspace);
        return () => ctx.registerWorkspace(null);
    }, [ctx, workspace]);
}