/**
 * Extrai indicadores numéricos espelhando o que o dashboard web exibe (Saídas-list / month-flow).
 * Usado na homologação 04.4B.2.1 — não altera UI.
 */
import type { FinanceData } from '../../lib/types/finance';
import { DEFAULT_DASHBOARD_FACETS } from '../dashboard/domain/dashboardFacetStorage';
import { computeDashboardMetrics } from '../dashboard/domain/dashboardMetrics';
import { gainsWithSyntheticExpectedSplits } from '../dashboard/domain/syntheticSplitGains';
import {
    aggregateExpenseTotals,
    civilMonthKey,
    expenseSummaryFromRows
} from '../dinheiro/domain/expenseSummaryStats';
import { filterExpensesInPeriod } from '../../lib/filterExpensesInPeriod';
import { expenseListPaymentStatus } from '../dinheiro/domain/expensePeriodListTotal';
import { filterCofrinhoSaidasListRows } from '../dinheiro/domain/cofrinhoInflowEvents';
import { expenseIsMarkedCofrinho } from '../dinheiro/domain/expenseLedgerBuckets';
import { acceptedOutgoingSplits } from '../dashboard/domain/splitRequestsForBalance';
import { computeMonthWalletFlowTotals } from '../dashboard/domain/monthWalletFlow';
import { roundMoneyHalfUp } from './canonicalMoney';
import type { BuildFinanceCanonicalPresentationParams } from './financeCanonicalPresentation';
import { buildFinanceCanonicalPresentation } from './financeCanonicalPresentation';
import { parseCanonicalCivilPeriod } from './canonicalPeriod';

function parseDashboardBrl(s: string): number {
    const cleaned = String(s ?? '')
        .replace(/\s/g, '')
        .replace(/R\$\s?/i, '')
        .replace(/\./g, '')
        .replace(',', '.');
    const n = Number(cleaned);
    return Number.isFinite(n) ? roundMoneyHalfUp(n) : 0;
}

export type WebVsCanonicalParityRow = {
    indicator: string;
    web: number | null;
    canonical: number | null;
    delta: number | null;
};

export function compareWebDashboardToCanonicalPresentation(
    data: FinanceData,
    params: BuildFinanceCanonicalPresentationParams
): {
    presentation: ReturnType<typeof buildFinanceCanonicalPresentation>;
    rows: WebVsCanonicalParityRow[];
    allZeroDelta: boolean;
} {
    const facets = params.facets ?? DEFAULT_DASHBOARD_FACETS;
    const civil = parseCanonicalCivilPeriod(params.period);
    if (!civil) {
        throw new Error('Período inválido');
    }
    const gainsForIncome = gainsWithSyntheticExpectedSplits({
        period: civil.internalPeriod,
        civilYear: params.civilYear,
        gains: data.userGains ?? [],
        expenses: data.userExpenses ?? [],
        accounts: data.userAccounts ?? [],
        splitBundle: data.expenseSplitRequests
    });
    const dash = computeDashboardMetrics({
        period: civil.internalPeriod,
        civilYear: params.civilYear,
        facets,
        gains: data.userGains ?? [],
        gainsForIncome,
        expenses: data.userExpenses ?? [],
        accounts: data.userAccounts ?? [],
        currency: data.userProfile?.currency ?? 'BRL',
        splitBundle: data.expenseSplitRequests,
        financeData: data,
        userProfile: data.userProfile,
        expenseTotalSource: 'saidas-list',
        balanceMode: 'month-flow'
    });

    const periodRows = filterExpensesInPeriod(data.userExpenses ?? [], data.userAccounts ?? [], civil.internalPeriod, params.civilYear, {
        paymentStatus: expenseListPaymentStatus()
    });
    const ledgerRows = filterCofrinhoSaidasListRows(
        periodRows,
        data.cofrinhoBuckets ?? [],
        data.cofrinhoApplications ?? [],
        false
    );
    const splitRequests = acceptedOutgoingSplits(data.expenseSplitRequests);
    const monthKey = civilMonthKey(civil.internalPeriod, params.civilYear) ?? '';
    const saidasUiTotal = expenseSummaryFromRows(ledgerRows, data.userAccounts ?? [], true, {
        splitRequests,
        allUserExpenses: data.userExpenses ?? null,
        monthKey
    }).total;
    const saidasCanonicalMain = aggregateExpenseTotals(
        ledgerRows.filter((m) => !expenseIsMarkedCofrinho(m)),
        data.userAccounts ?? [],
        { splitRequests, allUserExpenses: data.userExpenses ?? null, monthKey }
    ).total;

    const flow = computeMonthWalletFlowTotals(
        data.userExpenses ?? [],
        data.userAccounts ?? [],
        civil.internalPeriod,
        params.civilYear,
        data.expenseSplitRequests
    );

    const presentation = buildFinanceCanonicalPresentation(data, params);

    const pairs: Array<{ indicator: string; web: number; canonical: number }> = [
        {
            indicator: 'income.total',
            web: parseDashboardBrl(dash.income),
            canonical: parseFloat(presentation.income.total.amount)
        },
        {
            indicator: 'outflows.summaryTotal',
            web: parseDashboardBrl(dash.expenses),
            canonical: parseFloat(presentation.outflows.summaryTotal.amount)
        },
        {
            indicator: 'balance',
            web: parseDashboardBrl(dash.projection),
            canonical: parseFloat(presentation.balance.amount)
        },
        {
            indicator: 'outflows.ledgerMainTotal (sem cofrinho)',
            web: saidasCanonicalMain,
            canonical: parseFloat(presentation.outflows.ledgerMainTotal.amount)
        },
        {
            indicator: 'outflows.ledgerUiCardTotal (lista Saidas incl. cofrinho nas linhas)',
            web: saidasUiTotal,
            canonical: parseFloat(presentation.outflows.ledgerMainTotal.amount)
        },
        {
            indicator: 'outflows.mandatoryOut',
            web: flow.mandatoryOut,
            canonical: parseFloat(presentation.outflows.mandatoryOut.amount)
        }
    ];

    const rows: WebVsCanonicalParityRow[] = pairs.map(({ indicator, web, canonical }) => ({
        indicator,
        web,
        canonical,
        delta: roundMoneyHalfUp(web - canonical)
    }));

    const allZeroDelta = rows
        .filter((r) => !r.indicator.includes('ledgerUiCardTotal'))
        .every((r) => Math.abs(r.delta ?? 0) < 0.005);

    return { presentation, rows, allZeroDelta };
}