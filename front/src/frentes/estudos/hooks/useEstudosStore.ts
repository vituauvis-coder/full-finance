import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../app/AuthProvider';
import type { EstudosStore } from '../types';
import { readEstudosStore, setEstudosStorageUserId } from '../domain/estudosStorage';

export function useEstudosStore(): EstudosStore {
    const { user } = useAuth();
    const uid = user?.uid ?? null;

    const [store, setStore] = useState<EstudosStore>(() => {
        setEstudosStorageUserId(uid);
        return readEstudosStore();
    });

    const sync = useCallback(() => {
        setStore(readEstudosStore());
    }, []);

    useEffect(() => {
        setEstudosStorageUserId(uid);
        setStore(readEstudosStore());
    }, [uid]);

    useEffect(() => {
        window.addEventListener('storage', sync);
        window.addEventListener('meumundo-estudos-change', sync);
        return () => {
            window.removeEventListener('storage', sync);
            window.removeEventListener('meumundo-estudos-change', sync);
        };
    }, [sync]);

    return store;
}