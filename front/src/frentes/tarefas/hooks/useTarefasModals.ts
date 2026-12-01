import { useCallback, useState } from 'react';

export type TarefaCreateDefaults = {
    categoryId?: string;
    tripId?: string;
    dueDate?: string;
    dueTimeStart?: string;
    dueTimeEnd?: string;
    projectId?: string;
    projectBoardStatus?: string;
};

export function useTarefasModals() {
    const [editingId, setEditingId] = useState<string | null>(null);
    const [createOpen, setCreateOpen] = useState(false);
    const [createDefaults, setCreateDefaults] = useState<TarefaCreateDefaults | null>(null);

    const openCreate = useCallback(() => {
        setEditingId(null);
        setCreateDefaults(null);
        setCreateOpen(true);
    }, []);

    const openCreateAt = useCallback((defaults: TarefaCreateDefaults) => {
        setEditingId(null);
        setCreateDefaults(defaults);
        setCreateOpen(true);
    }, []);

    const openEdit = useCallback((id: string) => {
        setEditingId(id);
        setCreateDefaults(null);
        setCreateOpen(true);
    }, []);

    const closeModal = useCallback(() => {
        setCreateOpen(false);
        setEditingId(null);
        setCreateDefaults(null);
    }, []);

    return { createOpen, editingId, createDefaults, openCreate, openCreateAt, openEdit, closeModal };
}