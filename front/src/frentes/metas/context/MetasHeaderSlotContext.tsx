import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export type MetasHeaderWorkspace = {
    year: number;
    setYear: (y: number) => void;
    yearOptions: number[];
    onRefresh: () => void;
};

type Ctx = {
    requestNewGoal: () => void;
    registerOpenCreate: (fn: () => void) => void;
    workspace: MetasHeaderWorkspace | null;
    registerWorkspace: (ws: MetasHeaderWorkspace | null) => void;
};

const MetasHeaderSlotContext = createContext<Ctx | null>(null);

export function MetasHeaderSlotProvider({ children }: { children: ReactNode }) {
    const openCreateRef = useRef<() => void>(() => {});
    const [workspace, setWorkspace] = useState<MetasHeaderWorkspace | null>(null);

    const registerOpenCreate = useCallback((fn: () => void) => {
        openCreateRef.current = fn;
    }, []);

    const requestNewGoal = useCallback(() => {
        openCreateRef.current();
    }, []);

    const registerWorkspace = useCallback((ws: MetasHeaderWorkspace | null) => {
        setWorkspace(ws);
    }, []);

    const value = useMemo(
        () => ({ requestNewGoal, registerOpenCreate, workspace, registerWorkspace }),
        [requestNewGoal, registerOpenCreate, workspace, registerWorkspace]
    );

    return <MetasHeaderSlotContext.Provider value={value}>{children}</MetasHeaderSlotContext.Provider>;
}

export function useMetasRequestNewGoal() {
    const ctx = useContext(MetasHeaderSlotContext);
    return ctx?.requestNewGoal ?? (() => {});
}

export function useMetasHeaderWorkspace() {
    const ctx = useContext(MetasHeaderSlotContext);
    return ctx?.workspace ?? null;
}

export function useMetasHeaderRegistration(onAdd: () => void) {
    const ctx = useContext(MetasHeaderSlotContext);
    const onAddRef = useRef(onAdd);
    onAddRef.current = onAdd;

    useEffect(() => {
        if (!ctx) return;
        ctx.registerOpenCreate(() => onAddRef.current());
        return () => ctx.registerOpenCreate(() => {});
    }, [ctx]);
}

export function useMetasHeaderWorkspaceRegistration(workspace: MetasHeaderWorkspace | null) {
    const ctx = useContext(MetasHeaderSlotContext);

    useEffect(() => {
        if (!ctx) return;
        ctx.registerWorkspace(workspace);
        return () => ctx.registerWorkspace(null);
    }, [ctx, workspace]);
}