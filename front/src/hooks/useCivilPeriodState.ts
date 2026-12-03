import { startTransition, useCallback, useState } from 'react';
import { defaultCivilYear, defaultPeriod, periodFromMonthIndex } from '../lib/period';

export type CivilPeriodToolbarBindings = {
    period: string;
    year: number;
    onPeriodChange: (period: string) => void;
    onYearChange: (year: number) => void;
};

export function useCivilPeriodState(): CivilPeriodToolbarBindings & {
    selectChartMonth: (monthIndex: number, civilYear: number) => void;
} {
    const [period, setPeriod] = useState(defaultPeriod);
    const [year, setYear] = useState(defaultCivilYear);

    const selectChartMonth = useCallback((monthIndex: number, civilYear: number) => {
        startTransition(() => {
            setYear(civilYear);
            setPeriod(periodFromMonthIndex(monthIndex));
        });
    }, []);

    const onPeriodChange = useCallback((next: string) => {
        startTransition(() => setPeriod(next));
    }, []);

    const onYearChange = useCallback((next: number) => {
        startTransition(() => setYear(next));
    }, []);

    return {
        period,
        year,
        onPeriodChange,
        onYearChange,
        selectChartMonth
    };
}