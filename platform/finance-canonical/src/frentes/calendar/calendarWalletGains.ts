import type { FinanceData } from '../../lib/types/finance';
import { CIVIL_YEAR_PERIOD } from '../../lib/period';
import { gainsWithSyntheticExpectedSplits } from '../dashboard/domain/syntheticSplitGains';
import type { CalendarReadView } from './financeCalendarReadParams';

/**
 * Mesmas entradas que `WalletTriPanel` passa a `buildMonthDayMapTyped` /
 * `buildYearMonthMapTyped` (gravadas + projeção de séries + expectativas de rateio).
 */
export function calendarWalletGains(
    data: FinanceData,
    opts: {
        view: CalendarReadView;
        monthIndex: number;
        civilYear: number;
        now?: Date;
    }
) {
    const period = opts.view === 'year' ? CIVIL_YEAR_PERIOD : `month-${opts.monthIndex}`;
    return gainsWithSyntheticExpectedSplits({
        period,
        civilYear: opts.civilYear,
        gains: data.userGains ?? [],
        expenses: data.userExpenses ?? [],
        accounts: data.userAccounts ?? [],
        splitBundle: data.expenseSplitRequests,
        now: opts.now
    });
}