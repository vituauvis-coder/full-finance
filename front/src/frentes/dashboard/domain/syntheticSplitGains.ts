import type { Account, Movement, SplitBundle } from '../../../lib/types/finance';
import { filterGainsInPeriod } from '../../../lib/filterGainsInPeriod';
import { CIVIL_YEAR_PERIOD, isCivilYearPeriod } from '../../../lib/period';

/** Gráfico anual legado — tratado como ano civil no filtro de entradas. */
export const FLUX_CHART_SYNTHETIC_PERIOD = 'current-year';

const YEAR_WIDE_GAIN_PERIODS = new Set<string>([CIVIL_YEAR_PERIOD, FLUX_CHART_SYNTHETIC_PERIOD]);

/**
 * Entradas do painel no período civil: gravadas + projeção de séries (Salário/VR) + expectativas de rateio.
 */
export function gainsWithSyntheticExpectedSplits(params: {
    period: string;
    civilYear: number;
    gains: Movement[];
    expenses: Movement[];
    accounts: Account[];
    splitBundle?: SplitBundle;
    now?: Date;
}): Movement[] {
    const ctx = {
        expenses: params.expenses ?? [],
        accounts: params.accounts ?? [],
        outgoingSplits: params.splitBundle?.outgoing
    };
  const period =
        YEAR_WIDE_GAIN_PERIODS.has(params.period) || isCivilYearPeriod(params.period)
            ? CIVIL_YEAR_PERIOD
            : params.period;
    return filterGainsInPeriod(params.gains ?? [], period, params.civilYear, {}, ctx);
}