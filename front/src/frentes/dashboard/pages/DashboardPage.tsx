import { useMemo } from 'react';
import { CivilPeriodToolbar } from '../../../components/finance/CivilPeriodToolbar';
import { DashboardTriColumn } from '../components/DashboardTriColumn';
import { useFinanceData } from '../../../app/FinanceDataProvider';
import { useCivilPeriodState } from '../../../hooks/useCivilPeriodState';
import { FinancialFluxChart } from '../components/FinancialFluxChart';
import { useDashboardFacets } from '../context/DashboardFacetsContext';
import { computeDashboardMetrics, type DashboardMetricsDisplay } from '../domain/dashboardMetrics';
import { gainsWithSyntheticExpectedSplits } from '../domain/syntheticSplitGains';
import { acceptedOutgoingSplits } from '../domain/splitRequestsForBalance';
import { DashboardPageSkeleton } from '../../../components/skeleton/DashboardPageSkeleton';
import { useFinanceShellVeil } from '../../../hooks/useFinanceShellVeil';
import { isFinanceWebPresentationResumoEnabled } from '../../presentation/financeWebPresentationFlags';
import { dashboardPresentationKpisEligible } from '../../presentation/presentationReadEligibility';
import { dashboardMetricsFromPresentation } from '../../presentation/dashboardMetricsFromPresentation';
import { useFinancePresentationRead } from '../../presentation/useFinancePresentationRead';

const EMPTY_METRICS: DashboardMetricsDisplay = {
    balance: '—',
    income: '—',
    expenses: '—',
    projection: '—',
    incomeReady: false,
    expensesReady: false,
    projectionReady: false,
    incomeMom: { kind: 'hidden' },
    expensesMom: { kind: 'hidden' },
    projectionMom: { kind: 'hidden' },
    balanceMom: { kind: 'hidden' }
};

export function DashboardPage() {
    const { data, error } = useFinanceData();
    const resumoCanonicalFlag = isFinanceWebPresentationResumoEnabled();
    const showSkeleton = useFinanceShellVeil('dashboard');
    const facetsCtx = useDashboardFacets();
    const { period, year, onPeriodChange, onYearChange, selectChartMonth } = useCivilPeriodState();
    const currency = data?.userProfile?.currency ?? 'BRL';
    const facets = facetsCtx?.facets ?? { gains: new Set<'paid' | 'unpaid'>(), expenses: new Set() };
    const expenseCategories = facetsCtx?.expenseCategories ?? new Set<string>();
    const expenseCategoriesKey = [...expenseCategories].sort().join('|');
    const facetKey =
        [...facets.gains].sort().join(',') +
        '|' +
        [...facets.expenses].sort().join(',') +
        '|' +
        expenseCategoriesKey;

    const kpiCanonicalEligible = useMemo(
        () => dashboardPresentationKpisEligible(period, facets, expenseCategories),
        [period, facets, expenseCategories]
    );

    const presentationRead = useFinancePresentationRead(
        resumoCanonicalFlag && kpiCanonicalEligible,
        period,
        year
    );

    const dashboardGains = useMemo(() => {
        if (!data) return [];
        return gainsWithSyntheticExpectedSplits({
            period,
            civilYear: year,
            gains: data.userGains,
            expenses: data.userExpenses,
            accounts: data.userAccounts,
            splitBundle: data.expenseSplitRequests
        });
    }, [data, period, year]);

    const cards = useMemo((): DashboardMetricsDisplay => {
        if (!data) return EMPTY_METRICS;
        const legacy = computeDashboardMetrics({
            period,
            civilYear: year,
            facets,
            gains: data.userGains,
            gainsForIncome: dashboardGains,
            expenses: data.userExpenses,
            accounts: data.userAccounts,
            currency,
            expenseCategories: expenseCategories.size > 0 ? expenseCategories : undefined,
            splitBundle: data.expenseSplitRequests,
            financeData: data,
            userProfile: data.userProfile
        });
        const useCanonical =
            resumoCanonicalFlag &&
            kpiCanonicalEligible &&
            presentationRead.presentation &&
            !presentationRead.error;
        if (!useCanonical) return legacy;
        return dashboardMetricsFromPresentation(presentationRead.presentation!, currency, legacy);
    }, [
        data,
        period,
        year,
        facetKey,
        currency,
        facets,
        expenseCategories,
        dashboardGains,
        resumoCanonicalFlag,
        kpiCanonicalEligible,
        presentationRead.presentation,
        presentationRead.error
    ]);

    if (showSkeleton) {
        return <DashboardPageSkeleton />;
    }

    if (error || !data) {
        return (
            <section className="page active">
                <p role="alert">{error ?? 'Sem dados'}</p>
            </section>
        );
    }

    const canonicalKpiNotice =
        resumoCanonicalFlag && kpiCanonicalEligible && presentationRead.error ? (
            <p className="finance-canonical-fallback-hint" role="status">
                Indicadores do período no modo local (falha ao carregar contrato canônico).{' '}
                <button type="button" className="link-button" onClick={() => presentationRead.retry()}>
                    Tentar de novo
                </button>
            </p>
        ) : null;

    return (
        <section id="dashboard-page" className="page active dashboard-page--modern dashboard-page--compact">
            {canonicalKpiNotice}
            <CivilPeriodToolbar
                period={period}
                year={year}
                onPeriodChange={onPeriodChange}
                onYearChange={onYearChange}
                accent="dashboard"
            />
            <DashboardTriColumn
                period={period}
                civilYear={year}
                data={data}
                currency={currency}
                metrics={cards}
                gains={dashboardGains}
            />
            <FinancialFluxChart
                period={period}
                civilYear={year}
                gains={data.userGains}
                expenses={data.userExpenses}
                accounts={data.userAccounts}
                facets={facets}
                expenseCategories={expenseCategories.size > 0 ? expenseCategories : undefined}
                currency={currency}
                userProfile={data.userProfile}
                splitRequests={acceptedOutgoingSplits(data.expenseSplitRequests)}
                splitBundle={data.expenseSplitRequests}
                onSelectMonth={selectChartMonth}
            />
        </section>
    );
}