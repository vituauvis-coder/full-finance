import { useCallback, useEffect, useState } from 'react';

const STORAGE_PREFIX = 'meu-mundo-planner-month-notes:';

export function monthNotesKey(monthAnchor: Date): string {
    const y = monthAnchor.getFullYear();
    const m = String(monthAnchor.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
}

export function usePlannerMonthNotes(monthAnchor: Date) {
    const key = monthNotesKey(monthAnchor);
    const [notes, setNotesState] = useState('');

    useEffect(() => {
        try {
            setNotesState(localStorage.getItem(`${STORAGE_PREFIX}${key}`) ?? '');
        } catch {
            setNotesState('');
        }
    }, [key]);

    const setNotes = useCallback(
        (value: string) => {
            setNotesState(value);
            try {
                localStorage.setItem(`${STORAGE_PREFIX}${key}`, value);
            } catch {
                /* quota / private mode */
            }
        },
        [key]
    );

    return { notes, setNotes };
}