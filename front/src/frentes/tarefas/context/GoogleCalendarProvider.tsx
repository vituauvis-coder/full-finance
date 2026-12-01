import { createContext, useContext, type ReactNode } from 'react';
import { useGoogleCalendar } from '../hooks/useGoogleCalendar';

export type GoogleCalendarContextValue = ReturnType<typeof useGoogleCalendar>;

const GoogleCalendarContext = createContext<GoogleCalendarContextValue | null>(null);

export function GoogleCalendarProvider({ children }: { children: ReactNode }) {
    const value = useGoogleCalendar(true);
    return <GoogleCalendarContext.Provider value={value}>{children}</GoogleCalendarContext.Provider>;
}

export function useGoogleCalendarContext(): GoogleCalendarContextValue {
    const ctx = useContext(GoogleCalendarContext);
    if (!ctx) {
        throw new Error('useGoogleCalendarContext deve ser usado dentro de GoogleCalendarProvider');
    }
    return ctx;
}