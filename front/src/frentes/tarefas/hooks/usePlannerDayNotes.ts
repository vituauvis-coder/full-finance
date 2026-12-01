import { useCallback, useEffect, useState } from 'react';

const STORAGE_PREFIX = 'meu-mundo-planner-notes:';

export function usePlannerDayNotes(dayKey: string) {
    const [notes, setNotesState] = useState('');

    useEffect(() => {
        try {
            setNotesState(localStorage.getItem(`${STORAGE_PREFIX}${dayKey}`) ?? '');
        } catch {
            setNotesState('');
        }
    }, [dayKey]);

    const setNotes = useCallback(
        (value: string) => {
            setNotesState(value);
            try {
                localStorage.setItem(`${STORAGE_PREFIX}${dayKey}`, value);
            } catch {
                /* quota / private mode */
            }
        },
        [dayKey]
    );

    return { notes, setNotes };
}