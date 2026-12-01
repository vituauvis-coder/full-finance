import type { Account, Movement, SplitBundle } from '../../../lib/types/finance';

/** Entradas do painel — só ganhos persistidos (sem expectativa de estorno de rateio). */
export function gainsWithSyntheticExpectedSplits(params: {
    period: string;
    civilYear: number;
    gains: Movement[];
    expenses: Movement[];
    accounts: Account[];
    splitBundle?: SplitBundle;
    now?: Date;
}): Movement[] {
    return (params.gains ?? []).filter((g) => g);
}

/** Mantido para compatibilidade do gráfico anual (sem sintéticos). */
export const FLUX_CHART_SYNTHETIC_PERIOD = 'current-year';