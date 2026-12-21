import { cashBalanceAccountForDisplay } from '@motor/dinheiro/wallet-institution-functions.js';
import type { Account, Movement, SplitBundle } from '../../../lib/types/finance';
import { filterGainsInPeriod } from '../../../lib/filterGainsInPeriod';
import { CIVIL_YEAR_PERIOD, isCivilYearPeriod } from '../../../lib/period';
import { isCashBalanceAccountType } from '../../../lib/accounts';
import { gainCountsAsIncome } from '../../dinheiro/domain/gainIncome';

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

function gainCreditsCashBalanceAccount(gain: Movement, accounts: Account[]): boolean {
    if (!gainCountsAsIncome(gain)) return false;
    const accountId = gain.accountId;
    if (accountId == null || String(accountId).trim() === '') return false;
    const acc = accounts.find((a) => String(a.id) === String(accountId));
    if (!acc) return false;
    const inst = cashBalanceAccountForDisplay(acc, accounts) ?? acc;
    return isCashBalanceAccountType(inst.type);
}

/**
 * Entradas para `sumProjectedGainsForCalendarMonth` no saldo fim de mês do gráfico:
 * projeção oficial (`filterGainsInPeriod` / séries) + expectativas de rateio, sem `referenceOnly` bruto,
 * creditando só contas de caixa (benefício VR/alimentação fora do saldo em conta).
 */
export function gainsForChartBalanceProjection(params: {
    civilYear: number;
    gains: Movement[];
    expenses: Movement[];
    accounts: Account[];
    splitBundle?: SplitBundle;
    now?: Date;
}): Movement[] {
    const gainsRaw = (params.gains ?? []).filter((g) => g && !g.referenceOnly);
    const expanded = gainsWithSyntheticExpectedSplits({
        period: CIVIL_YEAR_PERIOD,
        civilYear: params.civilYear,
        gains: gainsRaw,
        expenses: params.expenses ?? [],
        accounts: params.accounts ?? [],
        splitBundle: params.splitBundle,
        now: params.now
    });
    const accounts = params.accounts ?? [];
    return expanded.filter((g) => gainCreditsCashBalanceAccount(g, accounts));
}