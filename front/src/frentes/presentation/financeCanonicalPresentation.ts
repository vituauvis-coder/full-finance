/**
 * Contrato financeiro canônico — Fase A (Sprint 04.4B.2).
 * Recompõe indicadores com os mesmos seletores do Meu Mundo Web (sem motor paralelo).
 */
import type { FinanceData, Movement } from '../../lib/types/finance';
import { filterExpensesInPeriod } from '../../lib/filterExpensesInPeriod';
import { filterGainsInPeriod } from '../../lib/filterGainsInPeriod';
import { isCashBalanceAccountType } from '../../lib/accounts';
import { monthIndexFromPeriod } from '../../lib/period';
import { gainMatchesDashboardFacet } from '../../lib/dashboardExpenseFacets';
import { DEFAULT_DASHBOARD_FACETS } from '../dashboard/domain/dashboardFacetStorage';
import { computeDashboardMetrics } from '../dashboard/domain/dashboardMetrics';
import {
    balancoFromIncomeAndMandatory,
    computeMonthWalletFlowTotals
} from '../dashboard/domain/monthWalletFlow';
import { computeDashboardWalletBuckets } from '../dashboard/domain/dashboardWalletBuckets';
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
import { walletAccountCashBalance } from '../dinheiro/domain/walletCashBalance';
import { cashBalanceAccountForDisplay } from '@motor/dinheiro/wallet-institution-functions.js';
import { gainCountsAsIncome } from '../dinheiro/domain/gainIncome';
import { canonicalMoneyAmount, roundMoneyHalfUp, toCanonicalMoney } from './canonicalMoney';

export const FINANCE_CANONICAL_PRESENTATION_VERSION = 1 as const;

export type BuildFinanceCanonicalPresentationParams = {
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
        period: string;
        civilYear: number;
        monthIndex: number;
        throughDay: number;
        currency: string;
        asOfInstant: string;
        bundleScope: 'authenticated_household_finance_data';
        semantics: {
            income: 'gainsWithSyntheticExpectedSplits + gainCountsAsIncome + facetas pagas/não pagas';
            incomeFixedExtra: 'isGainFixedCategory sobre linhas de renda';
            outflowsSummaryTotal: 'totalExpensesMatchingSaidasList / lista Saídas com cofrinhos';
            outflowsLedgerMainTotal:
                'aggregateExpenseTotals na lista Saídas sem expenseIsMarkedCofrinho (total principal da aba)';
            balance: 'renda − obrigatório (fixas + faturas); não subtrai extras nem cofrinhos';
            accountBalanceThroughDay: 'computeWalletSaldoThroughCivilDay — extrato liquidado por instituição';
            availableCashTotal: 'soma de walletAccountCashBalance em contas isCashBalanceAccountType do bundle';
        };
    };
    income: {
        total: { amount: string; received: string; pending: string };
        fixed: { amount: string };
        extra: { amount: string };
        counts: { received: number; pending: number };
    };
    outflows: {
        summaryTotal: { amount: string };
        ledgerMainTotal: { amount: string };
        buckets: {
            fixed: { amount: string; count: number };
            invoices: { amount: string; count: number };
            extras: { amount: string; count: number };
            cofrinhos: { amount: string; count: number };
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

function bucketAmount(
    buckets: ReturnType<typeof computeDashboardWalletBuckets>,
    key: 'fixed' | 'invoices' | 'extra' | 'cofrinhos'
): { amount: number; count: number } {
    const row = buckets.find((b) => b.key === key);
    return { amount: row?.amount ?? 0, count: row?.count ?? 0 };
}

export function buildFinanceCanonicalPresentation(
    data: FinanceData,
    params: BuildFinanceCanonicalPresentationParams
): FinanceCanonicalPresentation {
    const facets = params.facets ?? DEFAULT_DASHBOARD_FACETS;
    const now = params.now ?? new Date();
    const monthIndex = monthIndexFromPeriod(params.period);
    if (monthIndex < 0) {
        throw new Error('Período não suportado no contrato canônico Fase A (use month-N).');
    }
    const throughDay = resolveThroughDay(params.civilYear, monthIndex, params.throughDay, now);
    const currency = data.userProfile?.currency ?? 'BRL';
    const splitBundle = data.expenseSplitRequests;
    const splitRequests = acceptedOutgoingSplits(splitBundle);
    const monthKey = civilMonthKey(params.period, params.civilYear) ?? '';

    const gainsIncome = gainsForPeriod(data, params.period, params.civilYear);
    const gainRowsForStats = filterGainsInPeriod(
        data.userGains ?? [],
        params.period,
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
        params.period,
        params.civilYear,
        splitBundle
    );
    const buckets = computeDashboardWalletBuckets(
        data.userExpenses ?? [],
        data.userAccounts ?? [],
        params.period,
        params.civilYear,
        splitRequests
    );
    const fixedBucket = bucketAmount(buckets, 'fixed');
    const invBucket = bucketAmount(buckets, 'invoices');
    const extraBucket = bucketAmount(buckets, 'extra');
    const piggyBucket = bucketAmount(buckets, 'cofrinhos');

    const ledgerRows = ledgerMainRows(data, params.period, params.civilYear).filter(
        (m) => !expenseIsMarkedCofrinho(m)
    );
    const ledgerTotals = aggregateExpenseTotals(ledgerRows, data.userAccounts ?? [], {
        splitRequests,
        allUserExpenses: data.userExpenses ?? null,
        monthKey
    });

    computeDashboardMetrics({
        period: params.period,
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

    const cashAccounts = (data.userAccounts ?? []).filter((a) => isCashBalanceAccountType(a.type));
    const cashByInstitution = new Map<string, { accountId: string; label: string; amount: number }>();
    for (const account of cashAccounts) {
        const inst = cashBalanceAccountForDisplay(account, data.userAccounts ?? []) ?? account;
        const id = String(inst.id);
        const bal = walletAccountCashBalance(data, account, now);
        const label = (inst.name ?? account.name ?? 'Conta').trim() || 'Conta';
        const prev = cashByInstitution.get(id);
        if (prev) {
            prev.amount += bal;
        } else {
            cashByInstitution.set(id, { accountId: id, label, amount: bal });
        }
    }
    const cashSlices = [...cashByInstitution.values()]
        .filter((s) => Math.abs(s.amount) >= 0.005)
        .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label, 'pt-BR'));
    const cashTotal = cashSlices.reduce((acc, s) => acc + s.amount, 0);

    return {
        meta: {
            version: FINANCE_CANONICAL_PRESENTATION_VERSION,
            period: params.period,
            civilYear: params.civilYear,
            monthIndex,
            throughDay,
            currency,
            asOfInstant: now.toISOString(),
            bundleScope: 'authenticated_household_finance_data',
            semantics: {
                income: 'gainsWithSyntheticExpectedSplits + gainCountsAsIncome + facetas pagas/não pagas',
                incomeFixedExtra: 'isGainFixedCategory sobre linhas de renda',
                outflowsSummaryTotal: 'totalExpensesMatchingSaidasList / lista Saídas com cofrinhos',
                outflowsLedgerMainTotal:
                    'aggregateExpenseTotals na lista Saídas sem linhas expenseIsMarkedCofrinho (cofrinhos só no Resumo)',
                balance: 'renda − obrigatório (fixas + faturas); não subtrai extras nem cofrinhos',
                accountBalanceThroughDay: 'computeWalletSaldoThroughCivilDay — extrato liquidado por instituição',
                availableCashTotal:
                    'soma de walletAccountCashBalance em contas isCashBalanceAccountType do bundle'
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
            counts: { received: gainStats.receivedCount, pending: gainStats.pendingCount }
        },
        outflows: {
            summaryTotal: toCanonicalMoney(flow.totalOut),
            ledgerMainTotal: toCanonicalMoney(ledgerTotals.total),
            buckets: {
                fixed: {
                    amount: canonicalMoneyAmount(fixedBucket.amount),
                    count: fixedBucket.count
                },
                invoices: {
                    amount: canonicalMoneyAmount(invBucket.amount),
                    count: invBucket.count
                },
                extras: {
                    amount: canonicalMoneyAmount(extraBucket.amount),
                    count: extraBucket.count
                },
                cofrinhos: {
                    amount: canonicalMoneyAmount(piggyBucket.amount),
                    count: piggyBucket.count
                }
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
    const flow = computeMonthWalletFlowTotals(
        data.userExpenses ?? [],
        data.userAccounts ?? [],
        params.period,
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
            bucketsSumApproxSummary: Math.abs(sumBuckets - parseFloat(built.outflows.summaryTotal.amount)) <= 0.02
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