/**
 * Contrato financeiro canônico — Fase A (Sprint 04.4B.2).
 * Recompõe indicadores com os mesmos seletores do Meu Mundo Web (sem motor paralelo).
 */
import type { FinanceData, Movement } from '../../lib/types/finance';
import { filterExpensesInPeriod } from '../../lib/filterExpensesInPeriod';
import { filterGainsInPeriod } from '../../lib/filterGainsInPeriod';
import { daysInCivilMonth, parseCanonicalCivilPeriod } from './canonicalPeriod';
import { gainMatchesDashboardFacet } from '../../lib/dashboardExpenseFacets';
import { DEFAULT_DASHBOARD_FACETS } from '../dashboard/domain/dashboardFacetStorage';
import { computeDashboardMetrics } from '../dashboard/domain/dashboardMetrics';
import {
    balancoFromIncomeAndMandatory,
    computeMonthWalletFlowTotals
} from '../dashboard/domain/monthWalletFlow';
import { gainsWithSyntheticExpectedSplits } from '../dashboard/domain/syntheticSplitGains';
import { aggregateGainTotals } from '../dinheiro/domain/gainSummaryStats';
import {
    aggregateExpenseTotals,
    civilMonthKey
} from '../dinheiro/domain/expenseSummaryStats';
import { expenseListPaymentStatus } from '../dinheiro/domain/expensePeriodListTotal';
import { filterCofrinhoSaidasListRows } from '../dinheiro/domain/cofrinhoInflowEvents';
import { expenseIsMarkedCofrinho } from '../dinheiro/domain/expenseLedgerBuckets';
import { acceptedOutgoingSplits } from '../dashboard/domain/splitRequestsForBalance';
import {
    computeWalletSaldoByAccount,
    computeWalletSaldoThroughCivilDay
} from '../dashboard/domain/walletSaldoByAccount';
import {
    buildWalletCatalogCashSlices,
    sumWalletCatalogCashSlices
} from './walletCatalogCashSlices';
import { gainCountsAsIncome } from '../dinheiro/domain/gainIncome';
import { canonicalMoneyAmount, roundMoneyHalfUp, toCanonicalMoney } from './canonicalMoney';
import {
    buildCanonicalExpenseCategories,
    buildCanonicalIncomeLedger,
    buildCanonicalOutflowBuckets,
    type CanonicalCategorySlice,
    type CanonicalExpenseLine,
    type CanonicalGainLine,
    type CanonicalInvoicesBucket,
    type CanonicalOutflowBucketExtended
} from './financeCanonicalLedger';

export const FINANCE_CANONICAL_PRESENTATION_VERSION = 2 as const;

export type BuildFinanceCanonicalPresentationParams = {
    /** API externa: month-1 … month-12 (mês civil) */
    period: string;
    civilYear: number;
    /** Dia civil de corte (1–31). Omitido = regra web do mês corrente / planejamento. */
    throughDay?: number;
    now?: Date;
    /** Facetas do painel. Default = pagas + não pagas em entradas e saídas. */
    facets?: typeof DEFAULT_DASHBOARD_FACETS;
};

export type FinanceCanonicalPresentation = {
    meta: {
        version: typeof FINANCE_CANONICAL_PRESENTATION_VERSION;
        /** Query externa month-1 … month-12 */
        period: string;
        civilMonth: number;
        civilYear: number;
        monthIndex: number;
        throughDay: number;
        currency: string;
        asOfInstant: string;
        bundleScope: 'authenticated_household_finance_data';
        ledgerScope: 'household_finance_data_with_web_selectors_per_surface';
        semantics: {
            income: 'gainsWithSyntheticExpectedSplits + gainCountsAsIncome + facetas pagas/não pagas';
            incomeFixedExtra: 'isGainFixedCategory sobre linhas de renda';
            outflowsSummaryTotal: 'totalExpensesMatchingSaidasList / lista Saídas com cofrinhos';
            outflowsLedgerMainTotal:
                'aggregateExpenseTotals na lista Saídas sem expenseIsMarkedCofrinho (total principal da aba)';
            balance: 'renda − obrigatório (fixas + faturas); não subtrai extras nem cofrinhos';
            accountBalanceThroughDay: 'computeWalletSaldoThroughCivilDay — extrato liquidado por instituição';
            availableCashTotal:
                'Carteira web: buildWalletCatalogGroups + walletDisplayCashBalance (não saldo persistido/global)';
            incomeLedger:
                'filterGainsInPeriod + Entradas displayRows (gainCountsAsIncome | __syntheticExpectedSplit)';
            incomeCategories: 'gainTopLevelCategory + subcategorias sobre linhas statsBasis';
            outflowBucketPayments:
                'expenseRowAppearsPaid por linha (parcela/vencimento no período; fixa/recorrente por competência); partial agregado reservado';
            incomeCategoriesScope: 'gainCountsAsIncome sobre statsBasis (received + pending)';
            outflowCategoriesScope: 'household lista Saídas — soma líquida das linhas dos quatro buckets';
        };
    };
    income: {
        total: { amount: string; received: string; pending: string };
        fixed: { amount: string };
        extra: { amount: string };
        counts: { received: number; pending: number };
        ledger: {
            scope: 'household_entradas_list_rules';
            display: CanonicalGainLine[];
            statsBasis: CanonicalGainLine[];
        };
        categories: { scope: string; slices: CanonicalCategorySlice[] };
    };
    outflows: {
        summaryTotal: { amount: string };
        ledgerMainTotal: { amount: string };
        ledgerMain: { lines: CanonicalExpenseLine[] };
        categories: { scope: string; slices: CanonicalCategorySlice[] };
        buckets: {
            fixed: CanonicalOutflowBucketExtended;
            invoices: CanonicalInvoicesBucket;
            extras: CanonicalOutflowBucketExtended;
            cofrinhos: CanonicalOutflowBucketExtended;
        };
        /** Resumo: fixas + faturas + extras + cofrinhos (buckets). */
        mandatoryOut: { amount: string };
        discretionaryOut: { amount: string };
    };
    balance: { amount: string };
    accountBalance: {
        throughDay: number;
        total: { amount: string };
        byAccount: Array<{ accountId: string; label: string; amount: string }>;
    };
    availableCash: {
        total: { amount: string };
        byAccount: Array<{ accountId: string; label: string; amount: string }>;
    };
};

function resolveThroughDay(
    civilYear: number,
    monthIndex: number,
    throughDay: number | undefined,
    now: Date
): number {
    const daysInMonth = new Date(civilYear, monthIndex + 1, 0).getDate();
    if (throughDay != null && Number.isFinite(throughDay)) {
        return Math.min(Math.max(1, Math.floor(throughDay)), daysInMonth);
    }
    if (civilYear > now.getFullYear() || (civilYear === now.getFullYear() && monthIndex > now.getMonth())) {
        return daysInMonth;
    }
    if (civilYear === now.getFullYear() && monthIndex === now.getMonth()) {
        return Math.min(Math.max(1, now.getDate()), daysInMonth);
    }
    return daysInMonth;
}

function gainsForPeriod(data: FinanceData, period: string, civilYear: number): Movement[] {
    return gainsWithSyntheticExpectedSplits({
        period,
        civilYear,
        gains: data.userGains ?? [],
        expenses: data.userExpenses ?? [],
        accounts: data.userAccounts ?? [],
        splitBundle: data.expenseSplitRequests
    });
}

function expenseRowsForSaidasList(data: FinanceData, period: string, civilYear: number): Movement[] {
    return filterExpensesInPeriod(data.userExpenses ?? [], data.userAccounts ?? [], period, civilYear, {
        paymentStatus: expenseListPaymentStatus()
    });
}

function ledgerMainRows(data: FinanceData, period: string, civilYear: number): Movement[] {
    const periodRows = filterExpensesInPeriod(data.userExpenses ?? [], data.userAccounts ?? [], period, civilYear, {
        paymentStatus: expenseListPaymentStatus()
    });
    return filterCofrinhoSaidasListRows(
        periodRows,
        data.cofrinhoBuckets ?? [],
        data.cofrinhoApplications ?? [],
        false
    );
}

export function buildFinanceCanonicalPresentation(
    data: FinanceData,
    params: BuildFinanceCanonicalPresentationParams
): FinanceCanonicalPresentation {
    const facets = params.facets ?? DEFAULT_DASHBOARD_FACETS;
    const now = params.now ?? new Date();
    const civil = parseCanonicalCivilPeriod(params.period);
    if (!civil) {
        throw new Error('Período inválido no contrato canônico (use month-1 … month-12).');
    }
    const { monthIndex, internalPeriod, externalPeriod, civilMonth } = civil;
    const throughDay = resolveThroughDay(params.civilYear, monthIndex, params.throughDay, now);
    const currency = data.userProfile?.currency ?? 'BRL';
    const splitBundle = data.expenseSplitRequests;
    const splitRequests = acceptedOutgoingSplits(splitBundle);
    const monthKey = civilMonthKey(internalPeriod, params.civilYear) ?? '';

    const gainsIncome = gainsForPeriod(data, internalPeriod, params.civilYear);
    const gainRowsForStats = filterGainsInPeriod(
        data.userGains ?? [],
        internalPeriod,
        params.civilYear,
        { paymentStatus: new Set(['paid', 'unpaid']) },
        {
            expenses: data.userExpenses ?? [],
            accounts: data.userAccounts ?? [],
            outgoingSplits: splitBundle?.outgoing
        }
    );
    const gainStats = aggregateGainTotals(gainRowsForStats);

    const flow = computeMonthWalletFlowTotals(
        data.userExpenses ?? [],
        data.userAccounts ?? [],
        internalPeriod,
        params.civilYear,
        splitBundle
    );
    const ledgerRows = ledgerMainRows(data, internalPeriod, params.civilYear).filter(
        (m) => !expenseIsMarkedCofrinho(m)
    );
    const ledgerTotals = aggregateExpenseTotals(ledgerRows, data.userAccounts ?? [], {
        splitRequests,
        allUserExpenses: data.userExpenses ?? null,
        monthKey
    });

    computeDashboardMetrics({
        period: internalPeriod,
        civilYear: params.civilYear,
        facets,
        gains: data.userGains ?? [],
        gainsForIncome: gainsIncome,
        expenses: data.userExpenses ?? [],
        accounts: data.userAccounts ?? [],
        currency,
        splitBundle,
        financeData: data,
        userProfile: data.userProfile,
        expenseTotalSource: 'saidas-list',
        balanceMode: 'month-flow'
    });

    const incomeNum = sumDashboardIncome(gainsIncome, facets);
    const balanceNum = balancoFromIncomeAndMandatory(incomeNum, flow.mandatoryOut);

    const saldoSlices = computeWalletSaldoByAccount(data, params.civilYear, monthIndex, throughDay, {
        gainsInPeriod: gainsIncome,
        now
    });
    const saldoTotal = computeWalletSaldoThroughCivilDay(data, params.civilYear, monthIndex, throughDay, {
        gainsInPeriod: gainsIncome,
        now
    });

    const cashSlices = buildWalletCatalogCashSlices(data, params.civilYear, monthIndex, now).sort(
        (a, b) => b.amount - a.amount || a.label.localeCompare(b.label, 'pt-BR')
    );
    const cashTotal = sumWalletCatalogCashSlices(cashSlices);

    const incomeLedger = buildCanonicalIncomeLedger(data, internalPeriod, params.civilYear);
    const outflowLedger = buildCanonicalOutflowBuckets(
        data,
        internalPeriod,
        params.civilYear,
        monthKey,
        splitRequests,
        { now }
    );

    return {
        meta: {
            version: FINANCE_CANONICAL_PRESENTATION_VERSION,
            period: externalPeriod,
            civilMonth,
            civilYear: params.civilYear,
            monthIndex,
            throughDay,
            currency,
            asOfInstant: now.toISOString(),
            bundleScope: 'authenticated_household_finance_data',
            ledgerScope: 'household_finance_data_with_web_selectors_per_surface',
            semantics: {
                income: 'gainsWithSyntheticExpectedSplits + gainCountsAsIncome + facetas pagas/não pagas',
                incomeFixedExtra: 'isGainFixedCategory sobre linhas de renda',
                outflowsSummaryTotal: 'totalExpensesMatchingSaidasList / lista Saídas com cofrinhos',
                outflowsLedgerMainTotal:
                    'aggregateExpenseTotals na lista Saídas sem linhas expenseIsMarkedCofrinho (cofrinhos só no Resumo)',
                balance: 'renda − obrigatório (fixas + faturas); não subtrai extras nem cofrinhos',
                accountBalanceThroughDay: 'computeWalletSaldoThroughCivilDay — extrato liquidado por instituição',
                availableCashTotal:
                    'walletDisplayCashBalance (Carteira por instituição no mês civil; secundárias 0 salvo entrada no mês)',
                incomeLedger: 'filterGainsInPeriod + Entradas displayRows',
                incomeCategories: 'gainTopLevelCategory / subcategorias nas linhas de statsBasis',
                outflowBucketPayments:
                    'paid/pending por expenseRowAppearsPaid; basis distingue cartão vs conta; partial=0 até extensão fatura agregada',
                incomeCategoriesScope: 'gainCountsAsIncome / statsBasis',
                outflowCategoriesScope: 'linhas household lista Saídas (todos os buckets)'
            }
        },
        income: {
            total: {
                amount: canonicalMoneyAmount(incomeNum),
                received: canonicalMoneyAmount(gainStats.received),
                pending: canonicalMoneyAmount(gainStats.pending)
            },
            fixed: toCanonicalMoney(gainStats.fixed),
            extra: toCanonicalMoney(gainStats.extra),
            counts: { received: gainStats.receivedCount, pending: gainStats.pendingCount },
            ledger: {
                scope: 'household_entradas_list_rules',
                display: incomeLedger.displayLines,
                statsBasis: incomeLedger.statsLines
            },
            categories: {
                scope: 'household_gainCountsAsIncome_statsBasis',
                slices: incomeLedger.categories
            }
        },
        outflows: {
            summaryTotal: toCanonicalMoney(flow.totalOut),
            ledgerMainTotal: toCanonicalMoney(ledgerTotals.total),
            ledgerMain: { lines: outflowLedger.ledgerMainLines },
            categories: {
                scope: 'household_saidas_list_all_buckets_net',
                slices: buildCanonicalExpenseCategories([
                    ...outflowLedger.fixed.lines,
                    ...outflowLedger.invoices.lines,
                    ...outflowLedger.extras.lines,
                    ...outflowLedger.cofrinhos.lines
                ])
            },
            buckets: {
                fixed: outflowLedger.fixed,
                invoices: outflowLedger.invoices,
                extras: outflowLedger.extras,
                cofrinhos: outflowLedger.cofrinhos
            },
            mandatoryOut: toCanonicalMoney(flow.mandatoryOut),
            discretionaryOut: toCanonicalMoney(flow.discretionaryOut)
        },
        balance: { amount: canonicalMoneyAmount(balanceNum) },
        accountBalance: {
            throughDay,
            total: toCanonicalMoney(saldoTotal),
            byAccount: saldoSlices.map((s) => ({
                accountId: s.accountId,
                label: s.label,
                amount: canonicalMoneyAmount(s.amount)
            }))
        },
        availableCash: {
            total: toCanonicalMoney(cashTotal),
            byAccount: cashSlices.map((s) => ({
                accountId: s.accountId,
                label: s.label,
                amount: canonicalMoneyAmount(s.amount)
            }))
        }
    };
}

/** Comparação paridade: métricas independentes via seletores originais (sem passar pelo builder agregado). */
export function buildFinanceCanonicalPresentationReferenceChecks(
    data: FinanceData,
    params: BuildFinanceCanonicalPresentationParams
) {
    const built = buildFinanceCanonicalPresentation(data, params);
    const civil = parseCanonicalCivilPeriod(params.period);
    if (!civil) {
        throw new Error('Período inválido');
    }
    const flow = computeMonthWalletFlowTotals(
        data.userExpenses ?? [],
        data.userAccounts ?? [],
        civil.internalPeriod,
        params.civilYear,
        data.expenseSplitRequests
    );
    const sumBuckets =
        roundMoneyHalfUp(
            parseFloat(built.outflows.buckets.fixed.amount) +
                parseFloat(built.outflows.buckets.invoices.amount) +
                parseFloat(built.outflows.buckets.extras.amount) +
                parseFloat(built.outflows.buckets.cofrinhos.amount)
        );
    return {
        built,
        checks: {
            summaryEqualsFlowTotalOut: built.outflows.summaryTotal.amount === canonicalMoneyAmount(flow.totalOut),
            balanceEqualsIncomeMinusMandatory:
                built.balance.amount ===
                canonicalMoneyAmount(
                    parseFloat(built.income.total.amount) - parseFloat(built.outflows.mandatoryOut.amount)
                ),
            summaryMinusLedgerEqualsCofrinhosApprox:
                Math.abs(
                    parseFloat(built.outflows.summaryTotal.amount) -
                        parseFloat(built.outflows.ledgerMainTotal.amount) -
                        parseFloat(built.outflows.buckets.cofrinhos.amount)
                ) <= 0.02,
            bucketsSumApproxSummary: Math.abs(sumBuckets - parseFloat(built.outflows.summaryTotal.amount)) <= 0.02,
            incomeStatsLinesSumEqualsTotal:
                Math.abs(
                    built.income.ledger.statsBasis.reduce((s, l) => s + parseFloat(l.amount), 0) -
                        parseFloat(built.income.total.received) -
                        parseFloat(built.income.total.pending)
                ) <= 0.02,
            ledgerMainLinesSumEqualsLedgerMainTotal:
                Math.abs(
                    built.outflows.ledgerMain.lines.reduce((s, l) => s + parseFloat(l.amount), 0) -
                        parseFloat(built.outflows.ledgerMainTotal.amount)
                ) <= 0.02,
            incomeCategorySlicesSumEqualsStatsBasis:
                Math.abs(
                    built.income.categories.slices.reduce((s, c) => s + parseFloat(c.amount), 0) -
                        built.income.ledger.statsBasis.reduce((s, l) => s + parseFloat(l.amount), 0)
                ) <= 0.02,
            outflowCategorySlicesSumEqualsAllBucketLines:
                Math.abs(
                    built.outflows.categories.slices.reduce((s, c) => s + parseFloat(c.amount), 0) -
                        [
                            ...built.outflows.buckets.fixed.lines,
                            ...built.outflows.buckets.invoices.lines,
                            ...built.outflows.buckets.extras.lines,
                            ...built.outflows.buckets.cofrinhos.lines
                        ].reduce((s, l) => s + parseFloat(l.amount), 0)
                ) <= 0.02,
            invoiceBundlesNetSumEqualsInvoicesBucket:
                Math.abs(
                    built.outflows.buckets.invoices.bundles.reduce(
                        (s, b) => s + parseFloat(b.netAmount),
                        0
                    ) - parseFloat(built.outflows.buckets.invoices.amount)
                ) <= 0.02,
            invoiceBundlesGrossEqualsLineGrossSum:
                Math.abs(
                    built.outflows.buckets.invoices.bundles.reduce(
                        (s, b) => s + parseFloat(b.grossAmount),
                        0
                    ) -
                        built.outflows.buckets.invoices.lines.reduce(
                            (s, l) => s + parseFloat(l.grossAmount),
                            0
                        )
                ) <= 0.02
        }
    };
}

function sumDashboardIncome(
    gains: Movement[],
    facets: typeof DEFAULT_DASHBOARD_FACETS
): number {
    let total = 0;
    for (const g of gains) {
        if (!gainCountsAsIncome(g)) continue;
        if (!gainMatchesDashboardFacet(g, facets.gains)) continue;
        total += Number(g.amount) || 0;
    }
    return roundMoneyHalfUp(total);
}