import { useCallback, useState } from 'react';

export function useMetasModals() {
    const [editingId, setEditingId] = useState<string | null>(null);
    const [createOpen, setCreateOpen] = useState(false);

    const openCreate = useCallback(() => {
        setEditingId(null);
        setCreateOpen(true);
    }, []);

    const openEdit = useCallback((id: string) => {
        setEditingId(id);
        setCreateOpen(true);
    }, []);

    const closeModal = useCallback(() => {
        setCreateOpen(false);
        setEditingId(null);
    }, []);

    return { createOpen, editingId, openCreate, openEdit, closeModal };
}