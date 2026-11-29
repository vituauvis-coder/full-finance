import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';

type Ctx = {
    requestNewCourse: () => void;
    registerOpenCreate: (fn: () => void) => void;
};

const EstudosHeaderSlotContext = createContext<Ctx | null>(null);

export function EstudosHeaderSlotProvider({ children }: { children: ReactNode }) {
    const openCreateRef = useRef<() => void>(() => {});

    const registerOpenCreate = useCallback((fn: () => void) => {
        openCreateRef.current = fn;
    }, []);

    const requestNewCourse = useCallback(() => {
        openCreateRef.current();
    }, []);

    const value = useMemo(
        () => ({ requestNewCourse, registerOpenCreate }),
        [requestNewCourse, registerOpenCreate]
    );

    return <EstudosHeaderSlotContext.Provider value={value}>{children}</EstudosHeaderSlotContext.Provider>;
}

export function useEstudosRequestNewCourse() {
    const ctx = useContext(EstudosHeaderSlotContext);
    return ctx?.requestNewCourse ?? (() => {});
}

export function useEstudosHeaderRegistration(onAdd: () => void) {
    const ctx = useContext(EstudosHeaderSlotContext);
    const onAddRef = useRef(onAdd);
    onAddRef.current = onAdd;

    useEffect(() => {
        if (!ctx) return;
        ctx.registerOpenCreate(() => onAddRef.current());
        return () => ctx.registerOpenCreate(() => {});
    }, [ctx]);
}