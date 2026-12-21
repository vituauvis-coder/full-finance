/**
 * Fase 5.6 — Gráficos e fluxos read-only v1.
 * Motores: fluxSeries + fluxExpenseBreakdown (+ saldo opcional chart-month-balance).
 */
import { fetchYearChartBalanceSeries } from '@motor/dinheiro/chart-month-balance.js';
import type { FinanceData } from '../../lib/types/finance';
import { canonicalMoneyAmount } from '../presentation/canonicalMoney';
import {
    gainsWithSyntheticExpectedSplits,
    gainsForChartBalanceProjection,
    FLUX_CHART_SYNTHETIC_PERIOD
} from '../dashboard/domain/syntheticSplitGains';
import { acceptedOutgoingSplits } from '../dashboard/domain/splitRequestsForBalance';
import {
    buildSelectedMonthDailySeries,
    buildYearFluxSeries,
    type FluxSeriesPayload
} from '../dashboard/domain/fluxSeries';
import { computeWalletSaldoThroughCivilDay } from '../dashboard/domain/walletSaldoByAccount';
import { calendarWalletGains } from '../calendar/calendarWalletGains';
import { DEFAULT_DASHBOARD_FACETS } from '../dashboard/domain/dashboardFacetDefaults';
import {
    parseFluxReadCivilPeriod,
    parseFluxReadScope,
    parseFluxReadThroughDay,
    type BuildFinanceFluxReadParams,
    type FluxReadScope
} from './financeFluxReadParams';

export const FINANCE_FLUX_READ_PRESENTATION_VERSION = 1 as const;

export type FluxReadMoneyCell =
    | { amount: string; dataAvailable: true }
    | { amount: null; dataAvailable: false };

export type FluxReadBalanceCell =
    | { amount: string; dataAvailable: true; semantics: 'cashSaldoEndOfPeriod' }
    | { amount: null; dataAvailable: false; semantics: 'cashSaldoEndOfPeriod' };

function moneyCell(n: number): FluxReadMoneyCell {
    if (!Number.isFinite(n)) {
        return { amount: null, dataAvailable: false };
    }
    return { amount: canonicalMoneyAmount(n), dataAvailable: true };
}

function mapMoneyRow(values: number[]): FluxReadMoneyCell[] {
    return values.map((v) => moneyCell(v));
}

function sliceSeriesToThroughDay(payload: FluxSeriesPayload, throughDay: number): FluxSeriesPayload {
    const n = Math.min(throughDay, payload.labels.length);
    const slice = <T,>(arr: T[]) => arr.slice(0, n);
    return {
        labels: slice(payload.labels),
        gainData: slice(payload.gainData),
        expenseFixedData: slice(payload.expenseFixedData),
        expenseInvoiceData: slice(payload.expenseInvoiceData),
        expenseExtraData: slice(payload.expenseExtraData),
        expenseCofrinhoData: slice(payload.expenseCofrinhoData),
        expenseData: slice(payload.expenseData),
        netData: slice(payload.netData)
    };
}

async function buildBalanceEndSeries(
    data: FinanceData,
    civilYear: number,
    now: Date
): Promise<FluxReadBalanceCell[]> {
    const expenses = data.userExpenses ?? [];
    const accounts = data.userAccounts ?? [];
    const profile = data.userProfile ?? null;
    const splitRequests = acceptedOutgoingSplits(data.expenseSplitRequests);
    const gainsForBalanceProj = gainsForChartBalanceProjection({
        civilYear,
        gains: data.userGains ?? [],
        expenses,
        accounts,
        splitBundle: data.expenseSplitRequests,
        now
    });

    const values = await fetchYearChartBalanceSeries(
        civilYear,
        now,
        async (_start, end) => {
            const mi = end.getMonth();
            const day = end.getDate();
            const walletGains = calendarWalletGains(data, {
                view: 'month',
                monthIndex: mi,
                civilYear,
                now
            });
            const saldo = computeWalletSaldoThroughCivilDay(data, civilYear, mi, day, {
                now,
                gainsInPeriod: walletGains
            });
            return Number.isFinite(saldo) ? saldo : null;
        },
        gainsForBalanceProj,
        expenses,
        accounts,
        profile,
        splitRequests
    );

    return values.map((v) => {
        if (v == null || !Number.isFinite(v)) {
            return {
                amount: null,
                dataAvailable: false,
                semantics: 'cashSaldoEndOfPeriod' as const
            };
        }
        return {
            amount: canonicalMoneyAmount(v),
            dataAvailable: true,
            semantics: 'cashSaldoEndOfPeriod' as const
        };
    });
}

export async function buildFinanceFluxReadPresentation(
    data: FinanceData,
    params: BuildFinanceFluxReadParams
) {
    const now = params.now ?? new Date();
    const scope = params.scope;
    const civilYear = params.civilYear;
    const includeBalanceSeries = params.includeBalanceSeries === true;

    const accounts = data.userAccounts ?? [];
    const expenses = data.userExpenses ?? [];
    const gainsRaw = data.userGains ?? [];
    const splitRequests = acceptedOutgoingSplits(data.expenseSplitRequests);

    const facets = DEFAULT_DASHBOARD_FACETS;
    const expenseCategories = undefined;

    const civilPeriod = scope === 'month' ? parseFluxReadCivilPeriod(scope, params.period) : null;
    if (scope === 'month' && !civilPeriod) {
        throw new Error('period inválido');
    }

    const monthIndex = civilPeriod?.monthIndex;
    const throughDayRaw = scope === 'month' ? params.throughDay : undefined;
    const throughDay =
        scope === 'month'
            ? throughDayRaw != null
                ? parseFluxReadThroughDay(scope, throughDayRaw, civilYear, monthIndex!)
                : parseFluxReadThroughDay(scope, '', civilYear, monthIndex!)
            : undefined;
    const throughDayExplicit = scope === 'month' && throughDayRaw != null;

    const fluxGainsPeriod = scope === 'year' ? FLUX_CHART_SYNTHETIC_PERIOD : civilPeriod!.internalPeriod;
    const gainsForFlux = gainsWithSyntheticExpectedSplits({
        period: fluxGainsPeriod,
        civilYear,
        gains: gainsRaw,
        expenses,
        accounts,
        splitBundle: data.expenseSplitRequests,
        now
    });

    const fluxSeriesT0 =
        typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();

    let rawSeries: FluxSeriesPayload;
    if (scope === 'month') {
        rawSeries = buildSelectedMonthDailySeries(
            gainsForFlux,
            expenses,
            civilPeriod!.internalPeriod,
            civilYear,
            facets,
            accounts,
            splitRequests,
            expenseCategories
        );
        if (throughDay != null) {
            rawSeries = sliceSeriesToThroughDay(rawSeries, throughDay);
        }
    } else {
        rawSeries = buildYearFluxSeries(
            gainsForFlux,
            expenses,
            civilYear,
            facets,
            accounts,
            splitRequests,
            expenseCategories
        );
    }

    const currency = data.userProfile?.currency ?? 'BRL';

    const fluxSeriesMs =
        (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) -
        fluxSeriesT0;

    let balanceSeriesMs = 0;
    let balanceEnd: FluxReadBalanceCell[] | undefined;
    if (includeBalanceSeries && scope === 'year') {
        const balanceT0 =
            typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
        balanceEnd = await buildBalanceEndSeries(data, civilYear, now);
        balanceSeriesMs =
            (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) -
            balanceT0;
    }

    return {
        meta: {
            version: FINANCE_FLUX_READ_PRESENTATION_VERSION,
            scope,
            period: scope === 'month' ? civilPeriod!.externalPeriod : 'civil-year',
            civilYear,
            civilMonth: civilPeriod?.civilMonth,
            monthIndex,
            throughDay: scope === 'month' ? throughDay : undefined,
            throughDayExplicit: scope === 'month' ? throughDayExplicit : undefined,
            currency,
            timeZone: 'America/Recife' as const,
            semantics: 'fluxChart' as const,
            includeBalanceSeries,
            perf: {
                fluxSeriesMs: Math.round(fluxSeriesMs * 1000) / 1000,
                balanceSeriesMs: Math.round(balanceSeriesMs * 1000) / 1000
            },
            webParity: {
                facets: {
                    gains: [...DEFAULT_DASHBOARD_FACETS.gains],
                    expenses: [...DEFAULT_DASHBOARD_FACETS.expenses]
                },
                expenseCategories: null as null,
                customFiltersInV1: false
            },
            semanticsDoc: {
                temporal:
                    'Eixo civil America/Recife; scope=month sem throughDay = mês civil inteiro (paridade web); throughDay explícito recorta 1..N; scope=year = 12 meses civis.',
                filters:
                    'Facetas DEFAULT_DASHBOARD_FACETS (paid/unpaid em ganhos e despesas); sem filtro por categoria. Filtros personalizados do painel (localStorage / expenseCategories) ficam fora da v1.',
                gains:
                    'Entradas via filterGainsInPeriod + gainsWithSyntheticExpectedSplits (fixas, projetadas, rateio esperado) — gainCountsAsIncome.',
                expenses:
                    'Saídas via fluxExpenseBreakdown / computeDashboardWalletBuckets — fixas, faturas, extras, cofrinhos; rateios líquidos.',
                net: 'balancoFromFluxBreakdown: entradas − (fixas + faturas); extras/cofrinhos não entram no balanço.',
                balanceEnd:
                    'Opcional (includeBalanceSeries=1, scope=year): saldo em conta fim do mês — chart-month-balance + computeWalletSaldoThroughCivilDay; distinto do net.',
                projectedVsLiquidated:
                    'Série de fluxo mistura competência civil e projeções de ganhos; saldo usa motor wallet com calendarWalletGains em meses futuros.',
                zeroVsUnavailable:
                    'amount com dataAvailable:true e "0.00" é zero efetivo; amount:null e dataAvailable:false indica indisponível (ex. saldo não calculável).'
            },
            sources: {
                series: 'fluxSeries.buildYearFluxSeries | buildSelectedMonthDailySeries',
                expenses: 'fluxExpenseBreakdown',
                gains: 'syntheticSplitGains.gainsWithSyntheticExpectedSplits',
                balanceEnd: includeBalanceSeries
                    ? 'chart-month-balance.fetchYearChartBalanceSeries + walletSaldoByAccount'
                    : undefined
            }
        },
        series: {
            labels: rawSeries.labels,
            gains: mapMoneyRow(rawSeries.gainData),
            expenses: {
                fixed: mapMoneyRow(rawSeries.expenseFixedData),
                invoice: mapMoneyRow(rawSeries.expenseInvoiceData),
                extra: mapMoneyRow(rawSeries.expenseExtraData),
                piggyBank: mapMoneyRow(rawSeries.expenseCofrinhoData),
                total: mapMoneyRow(rawSeries.expenseData)
            },
            net: mapMoneyRow(rawSeries.netData),
            ...(balanceEnd ? { balanceEnd } : {})
        }
    };
}

export type FinanceFluxReadPresentation = Awaited<ReturnType<typeof buildFinanceFluxReadPresentation>>;

export function fluxReadScopeFromQuery(scopeRaw: unknown): FluxReadScope {
    return parseFluxReadScope(scopeRaw);
}