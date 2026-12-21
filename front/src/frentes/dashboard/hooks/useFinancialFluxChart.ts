import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildSelectedMonthDailySeries, buildYearFluxSeries } from '../domain/fluxSeries';
import { acceptedOutgoingSplits } from '../domain/splitRequestsForBalance';
import { FLUX_CHART_SYNTHETIC_PERIOD, gainsWithSyntheticExpectedSplits } from '../domain/syntheticSplitGains';
import {
    loadFluxChartBalanceSeries,
    subscribeFluxBalanceSeriesCache
} from '../domain/fluxBalanceSeriesCache';
import { MONTH_NAMES, monthIndexFromPeriod } from '../../../lib/period';
import type { Account, DashboardFacets, Movement, SplitBundle, UserProfile } from '../../../lib/types/finance';

export const REPORTS_CHART_SHOW_SALDO_TOTAL_KEY = 'reports.financialChart.showSaldoTotal';

export type FluxChartSeries = {
    labels: string[];
    gainData: number[];
    expenseFixedData: number[];
    expenseInvoiceData: number[];
    expenseExtraData: number[];
    expenseCofrinhoData: number[];
    expenseData: number[];
    netData: number[];
    balanceData: (number | null)[];
};

export type FluxChartScope = 'year' | 'month';
export type FluxChartViz = 'bar' | 'line';

export function readShowSaldoTotal(): boolean {
    try {
        return localStorage.getItem(REPORTS_CHART_SHOW_SALDO_TOTAL_KEY) === '1';
    } catch {
        return false;
    }
}

export function writeShowSaldoTotal(show: boolean) {
    try {
        localStorage.setItem(REPORTS_CHART_SHOW_SALDO_TOTAL_KEY, show ? '1' : '0');
    } catch {
        /* ignore */
    }
}

export function useFinancialFluxChart(params: {
    period: string;
    civilYear: number;
    gains: Movement[];
    expenses: Movement[];
    accounts: Account[];
    facets: DashboardFacets;
    expenseCategories?: ReadonlySet<string>;
    chartType: FluxChartScope;
    userProfile?: UserProfile | null;
    splitRequests?: unknown[] | null;
    splitBundle?: SplitBundle;
    /** `userProfile.id` — cache de saldo por usuário/ano */
    financeUserId?: string | null;
}) {
    const [showSaldoTotal, setShowSaldoTotal] = useState(readShowSaldoTotal);
    const [balanceData, setBalanceData] = useState<(number | null)[]>([]);
    const [balanceLoading, setBalanceLoading] = useState(false);
    const [balanceError, setBalanceError] = useState<string | null>(null);
    const [balanceFetchToken, setBalanceFetchToken] = useState(0);
    const [cacheGeneration, setCacheGeneration] = useState(0);

    const financeUserId = params.financeUserId ?? params.userProfile?.id ?? null;

    useEffect(() => subscribeFluxBalanceSeriesCache(() => setCacheGeneration((g) => g + 1)), []);

    const yearChart = params.chartType === 'year';
    const fluxGainsPeriod = yearChart ? FLUX_CHART_SYNTHETIC_PERIOD : params.period;
    const gainsForFlux = useMemo(() => {
        return gainsWithSyntheticExpectedSplits({
            period: fluxGainsPeriod,
            civilYear: params.civilYear,
            gains: params.gains,
            expenses: params.expenses,
            accounts: params.accounts,
            splitBundle: params.splitBundle
        });
    }, [
        fluxGainsPeriod,
        params.civilYear,
        params.gains,
        params.expenses,
        params.accounts,
        params.splitBundle
    ]);

    const expenseSplits = useMemo(
        () => acceptedOutgoingSplits(params.splitBundle),
        [params.splitBundle]
    );

    const baseSeries = useMemo(() => {
        if (params.chartType === 'month') {
            return buildSelectedMonthDailySeries(
                gainsForFlux,
                params.expenses,
                params.period,
                params.civilYear,
                params.facets,
                params.accounts,
                expenseSplits,
                params.expenseCategories
            );
        }
        return buildYearFluxSeries(
            gainsForFlux,
            params.expenses,
            params.civilYear,
            params.facets,
            params.accounts,
            expenseSplits,
            params.expenseCategories
        );
    }, [
        gainsForFlux,
        expenseSplits,
        params.chartType,
        params.period,
        params.civilYear,
        params.facets,
        params.expenseCategories,
        params.expenses,
        params.accounts
    ]);

    const retryBalanceSeries = useCallback(() => {
        setBalanceFetchToken((t) => t + 1);
    }, []);

    useEffect(() => {
        if (!showSaldoTotal || params.chartType !== 'year') {
            setBalanceData([]);
            setBalanceLoading(false);
            setBalanceError(null);
            return;
        }
        const uid = String(financeUserId ?? '').trim();
        if (!uid) {
            setBalanceData([]);
            setBalanceLoading(false);
            setBalanceError('Sessão indisponível para carregar saldo do gráfico.');
            return;
        }

        let cancelled = false;
        setBalanceLoading(true);
        setBalanceError(null);
        void (async () => {
            try {
                const bypass = balanceFetchToken > 0;
                const balances = await loadFluxChartBalanceSeries(uid, params.civilYear, { bypassCache: bypass });
                if (!cancelled) {
                    setBalanceData(balances);
                    setBalanceError(null);
                }
            } catch (e) {
                if (!cancelled) {
                    setBalanceData([]);
                    setBalanceError(e instanceof Error ? e.message : 'Erro ao carregar saldo do gráfico');
                }
            } finally {
                if (!cancelled) setBalanceLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [
        showSaldoTotal,
        params.chartType,
        params.civilYear,
        financeUserId,
        balanceFetchToken,
        cacheGeneration
    ]);

    const series: FluxChartSeries = useMemo(
        () => ({
            ...baseSeries,
            balanceData: showSaldoTotal && params.chartType === 'year' ? balanceData : []
        }),
        [baseSeries, balanceData, showSaldoTotal, params.chartType]
    );

    const monthLabel = MONTH_NAMES[monthIndexFromPeriod(params.period)];
    const title =
        params.chartType === 'month'
            ? `Fluxo diário — ${monthLabel} ${params.civilYear}`
            : `Fluxo ${params.civilYear}`;

    const toggleSaldoTotal = () => {
        setShowSaldoTotal((v) => {
            const next = !v;
            writeShowSaldoTotal(next);
            if (!next) setBalanceError(null);
            return next;
        });
    };

    const monthIndexForHighlight = monthIndexFromPeriod(params.period);

    return {
        series,
        title,
        showSaldoTotal,
        balanceLoading,
        balanceError,
        retryBalanceSeries,
        toggleSaldoTotal,
        monthIndexForHighlight
    };
}