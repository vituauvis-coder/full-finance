/**
 * Fase 5.1 / 5.1.2 — leitura canônica Cofrinhos (contrato Apple + paridade web).
 */
import type { FinanceData, Movement } from '../../lib/types/finance';
import type { CofrinhoApplication, CofrinhoBucket, CofrinhoBucketGoal } from '../dinheiro/domain/cofrinhoAggregations';
import { cofrinhoExpensesForUser } from '../dinheiro/domain/cofrinhoExpenseScope';
import { buildCofrinhoAnnualChartSeries } from '../dinheiro/domain/cofrinhoAnnualChartData';
import { defaultCofrinhosLedgerFilters } from '../dinheiro/domain/cofrinhoLedgerFilters';
import {
    buildCofrinhoLedgerRows,
    type CofrinhoLedgerRow,
    type CofrinhoTripPayloadOutflow
} from '../dinheiro/domain/cofrinhoLedgerRows';
import { listCofrinhoPoolPendingByMonth, totalCofrinhoPoolPending } from '../dinheiro/domain/cofrinhoPending';
import { cofrinhoHeroSummary } from '../dinheiro/domain/cofrinhoSummaryStats';
import type { CofrinhoMonthlyBalance } from '../dinheiro/domain/cofrinhoMonthlyBalances';
import {
    accountIdsForBucketReconcile,
    accountLabel
} from '../dinheiro/domain/cofrinhoReconcileAccounts';
import type { CofrinhoPeriodScope } from '../dinheiro/domain/cofrinhoPeriodScope';
import { mergeCofrinhoLedgerWithYield } from '../dinheiro/domain/cofrinhoYieldLedger';
import { collectCofrinhoInflowEvents } from '../dinheiro/domain/cofrinhoInflowEvents';
import { computeCofrinhoBucketReadProgress } from './cofrinhoBucketReadProgress';
import {
    assertCofrinhoReadUserId,
    parseCofrinhoCivilYear,
    parseCofrinhoThroughYearMonth
} from './cofrinhoReadParams';
import {
    buildCofrinhoTripFinanceSummaries,
    type OfficialTripFinanceView,
    type TripFinanceByTripId
} from './cofrinhoTripFinanceRead';

export const COFRINHO_READ_PRESENTATION_VERSION = 2 as const;

const ALL_YEARS_SCOPE: CofrinhoPeriodScope = { kind: 'all-years' };

export type BuildCofrinhoReadParams = {
    userId: string;
    throughYearMonth?: string;
    chartYear?: number;
    goalYear?: number;
    /** Saída de `listTripFinanceMovementsReadOnly` (`null` = viagem não autorizada). */
    tripFinanceByTripId?: TripFinanceByTripId;
    /** Rota HTTP: não usar fallback bundle-only para viagens. */
    officialTripFinanceOnly?: boolean;
};

function moneyString(n: number): string {
    return (Math.round(n * 100) / 100).toFixed(2);
}

function readBuckets(data: FinanceData): CofrinhoBucket[] {
    return [...(data.cofrinhoBuckets ?? [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

function readApplications(data: FinanceData): CofrinhoApplication[] {
    return data.cofrinhoApplications ?? [];
}

function readGoals(data: FinanceData): CofrinhoBucketGoal[] {
    return data.cofrinhoBucketGoals ?? [];
}

function readMonthlyBalances(data: FinanceData): CofrinhoMonthlyBalance[] {
    return data.cofrinhoMonthlyBalances ?? [];
}

function readTripPayload(data: FinanceData): CofrinhoTripPayloadOutflow[] {
    return data.cofrinhoTripPayloadOutflows ?? [];
}

function serializeLedgerRow(row: CofrinhoLedgerRow) {
    return {
        id: row.id,
        kind: row.kind,
        yearMonth: row.yearMonth,
        bucketId: row.bucketId,
        bucketName: row.bucketName,
        accountId: row.accountId ?? '',
        accountLabel: row.accountLabel,
        amount: moneyString(row.amount),
        title: row.title,
        recordDate: row.recordDate,
        isYield: Boolean(row.isYield),
        deletable: row.deletable,
        editable: row.editable,
        expenseId: row.expenseId,
        applicationId: row.applicationId,
        yieldSnapshotId: row.yieldSnapshotId,
        yieldMonthKey: row.yieldMonthKey
    };
}

function serializeAnnualChart(series: ReturnType<typeof buildCofrinhoAnnualChartSeries>) {
    return {
        year: series.year,
        buckets: series.buckets,
        points: series.points.map((p) => {
            const base: Record<string, string | number> = {
                index: p.index,
                label: p.label,
                yearMonth: p.yearMonth,
                monthInflow: moneyString(p.monthInflow),
                monthYield: moneyString(p.monthYield),
                cumulative: moneyString(p.cumulative)
            };
            for (const b of series.buckets) {
                const v = p[b.stackKey];
                base[b.stackKey] = moneyString(Number(v) || 0);
            }
            return base;
        })
    };
}

export type CofrinhoReadPresentation = {
    meta: {
        version: typeof COFRINHO_READ_PRESENTATION_VERSION;
        scope: 'user-expenses';
        throughYearMonth: string;
        chartYear: number;
        goalYear: number;
        currency: string;
        semantics: {
            hero: 'ledger-net-all-buckets-through-9999-12-plus-registered-yield-all-time';
            heroAverageMonthly: 'gross-inflow-months-all-time';
            buckets: 'ledger-net-throughYearMonth-plus-yield-throughYearMonth';
            bucketGrossInflow: 'sum-inflow-events-throughYearMonth-bruto';
            pool: 'pool-expense-amounts-post-fifo-read-model';
            statementRows: 'all-years-ledger-plus-yield-snapshots';
            annualChart: 'civil-year-chartYear-net-inflows-minus-outflows';
            tripTotals: 'merge-trip-finance-view-cofrinho-lines';
        };
    };
    summary: {
        totalContributed: string;
        totalAccumulated: string;
        averageMonthlyContribution: string;
        totalYield: string;
    };
    pool: {
        pendingTotal: string;
        pendingByMonth: { yearMonth: string; label: string; amount: string }[];
    };
    buckets: {
        id: string;
        name: string;
        kind: string;
        colorKey?: string;
        userId: string;
        tripId?: string;
        /** Aportes brutos (inflows) até a competência — paridade card web `sumAllocatedByBucket` no recorte. */
        grossInflowThroughMonth: string;
        /** Principal líquido no ledger até a competência. */
        netContributed: string;
        registeredYieldAllTime: string;
        yieldThroughMonth: string;
        netWithYield: string;
        progress: {
            targetAmount: string;
            deadlineIso: string | null;
            deadlineLabel: string;
            progressFraction: number;
            remaining: string;
            averageMonthlyContribution: string;
            requiredMonthlyPace: string | null;
            monthsUntilDeadline: number | null;
            goalAchieved: boolean;
            deadlineExpired: boolean;
        };
        linkedAccounts: { accountId: string; label: string }[];
    }[];
    ledger: {
        defaultFilters: ReturnType<typeof defaultCofrinhosLedgerFilters>;
        rows: ReturnType<typeof serializeLedgerRow>[];
    };
    yieldHistory: ReturnType<typeof serializeLedgerRow>[];
    annualChart: ReturnType<typeof serializeAnnualChart>;
    trips: {
        tripId: string;
        bucketId?: string;
        financeLines: {
            id: string;
            ledgerKind: string;
            amount: string;
            tripExpenseId?: string | null;
            description?: string;
            date?: string | null;
            source?: string;
        }[];
        totals: { aportes: string; gastosCofrinho: string; remaining: string };
        /** Saldo líquido + rendimento da caixinha vinculada (≠ aportes brutos da viagem). */
        linkedBucketNetWithYield?: string;
    }[];
};

function grossInflowThroughMonth(
    bucketId: string,
    throughYearMonth: string,
    buckets: CofrinhoBucket[],
    applications: CofrinhoApplication[],
    expenses: Movement[]
): number {
    const id = String(bucketId);
    const through = String(throughYearMonth);
    const sum = collectCofrinhoInflowEvents(buckets, applications, expenses)
        .filter((ev) => ev.bucketId === id && ev.yearMonth <= through)
        .reduce((s, ev) => s + ev.amount, 0);
    return Math.round(sum * 100) / 100;
}

export function buildCofrinhoReadPresentation(
    data: FinanceData,
    params: BuildCofrinhoReadParams
): CofrinhoReadPresentation {
    const userId = assertCofrinhoReadUserId(params.userId);
    const throughYearMonth = parseCofrinhoThroughYearMonth(params.throughYearMonth);
    const fallbackYear = new Date().getFullYear();
    const chartYear = parseCofrinhoCivilYear(params.chartYear, fallbackYear);
    const goalYear = parseCofrinhoCivilYear(params.goalYear ?? params.chartYear, chartYear);

    const buckets = readBuckets(data);
    const applications = readApplications(data);
    const goals = readGoals(data);
    const monthlyBalances = readMonthlyBalances(data);
    const accounts = data.userAccounts ?? [];
    const tripPayload = readTripPayload(data);
    const expenses = cofrinhoExpensesForUser(data.userExpenses ?? [], userId);
    const currency = String(data.userProfile?.currency ?? 'BRL');

    const summary = cofrinhoHeroSummary(
        buckets,
        applications,
        expenses,
        monthlyBalances,
        accounts,
        tripPayload
    );

    const poolPending = listCofrinhoPoolPendingByMonth(expenses);

    const bucketRows = buckets.map((bucket) => {
        const progress = computeCofrinhoBucketReadProgress(
            bucket,
            buckets,
            applications,
            expenses,
            monthlyBalances,
            accounts,
            tripPayload,
            goals,
            goalYear,
            throughYearMonth
        );
        const reconcileMonth =
            throughYearMonth === '9999-12'
                ? `${fallbackYear}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
                : throughYearMonth;
        const accountIds = accountIdsForBucketReconcile(
            bucket.id,
            buckets,
            applications,
            expenses,
            monthlyBalances,
            reconcileMonth,
            accounts,
            tripPayload
        );

        const gross = grossInflowThroughMonth(
            bucket.id,
            throughYearMonth,
            buckets,
            applications,
            expenses
        );

        return {
            id: String(bucket.id),
            name: String(bucket.name ?? ''),
            kind: String(bucket.kind ?? ''),
            colorKey: bucket.colorKey ? String(bucket.colorKey) : undefined,
            userId: String(bucket.userId ?? ''),
            tripId: bucket.tripId ? String(bucket.tripId) : undefined,
            grossInflowThroughMonth: moneyString(gross),
            netContributed: moneyString(progress.netContributed),
            registeredYieldAllTime: moneyString(progress.registeredYieldAllTime),
            yieldThroughMonth: moneyString(progress.yieldThroughMonth),
            netWithYield: moneyString(progress.balanceWithYield),
            progress: {
                targetAmount: moneyString(progress.targetAmount),
                deadlineIso: progress.deadlineIso,
                deadlineLabel: progress.deadlineLabel,
                progressFraction: progress.progressFraction,
                remaining: moneyString(progress.remaining),
                averageMonthlyContribution: moneyString(progress.averageMonthlyContribution),
                requiredMonthlyPace:
                    progress.requiredMonthlyPace == null
                        ? null
                        : moneyString(progress.requiredMonthlyPace),
                monthsUntilDeadline: progress.monthsUntilDeadline,
                goalAchieved: progress.goalAchieved,
                deadlineExpired: progress.deadlineExpired
            },
            linkedAccounts: accountIds.map((accountId) => ({
                accountId,
                label: accountLabel(accounts, accountId)
            }))
        };
    });

    const ledgerBase = buildCofrinhoLedgerRows(
        expenses,
        applications,
        buckets,
        accounts,
        ALL_YEARS_SCOPE,
        tripPayload
    );
    const ledgerMerged = mergeCofrinhoLedgerWithYield(
        ledgerBase,
        monthlyBalances,
        buckets,
        ALL_YEARS_SCOPE,
        accounts
    );
    const yieldHistory = mergeCofrinhoLedgerWithYield(
        [],
        monthlyBalances,
        buckets,
        ALL_YEARS_SCOPE,
        accounts
    ).filter((r) => r.isYield);

    const tripSummaries = buildCofrinhoTripFinanceSummaries(
        buckets,
        expenses,
        tripPayload,
        params.tripFinanceByTripId,
        Boolean(params.officialTripFinanceOnly)
    );
    const annualChartSeries = buildCofrinhoAnnualChartSeries(
        buckets,
        applications,
        expenses,
        chartYear,
        monthlyBalances
    );

    return {
        meta: {
            version: COFRINHO_READ_PRESENTATION_VERSION,
            scope: 'user-expenses',
            throughYearMonth,
            chartYear,
            goalYear,
            currency,
            semantics: {
                hero: 'ledger-net-all-buckets-through-9999-12-plus-registered-yield-all-time',
                heroAverageMonthly: 'gross-inflow-months-all-time',
                buckets: 'ledger-net-throughYearMonth-plus-yield-throughYearMonth',
                bucketGrossInflow: 'sum-inflow-events-throughYearMonth-bruto',
                pool: 'pool-expense-amounts-post-fifo-read-model',
                statementRows: 'all-years-ledger-plus-yield-snapshots',
                annualChart: 'civil-year-chartYear-net-inflows-minus-outflows',
                tripTotals: 'merge-trip-finance-view-cofrinho-lines'
            }
        },
        summary: {
            totalContributed: moneyString(summary.totalContributed),
            totalAccumulated: moneyString(summary.totalAccumulated),
            averageMonthlyContribution: moneyString(summary.averageMonthlyContribution),
            totalYield: moneyString(summary.totalYield)
        },
        pool: {
            pendingTotal: moneyString(totalCofrinhoPoolPending(expenses)),
            pendingByMonth: poolPending.map((row) => ({
                yearMonth: row.yearMonth,
                label: row.label,
                amount: moneyString(row.amount)
            }))
        },
        buckets: bucketRows,
        ledger: {
            defaultFilters: defaultCofrinhosLedgerFilters(),
            rows: ledgerMerged.map(serializeLedgerRow)
        },
        yieldHistory: yieldHistory.map(serializeLedgerRow),
        annualChart: serializeAnnualChart(annualChartSeries),
        trips: tripSummaries.map((t) => {
            const linked = t.bucketId
                ? bucketRows.find((b) => b.id === t.bucketId)
                : undefined;
            return {
            tripId: t.tripId,
            bucketId: t.bucketId,
            linkedBucketNetWithYield: linked?.netWithYield,
            financeLines: t.financeLines.map((l) => ({
                id: l.id,
                ledgerKind: l.ledgerKind,
                amount: moneyString(l.amount),
                tripExpenseId: l.tripExpenseId,
                description: l.description,
                date: l.date,
                source: l.source
            })),
            totals: {
                aportes: moneyString(t.totals.aportes),
                gastosCofrinho: moneyString(t.totals.gastosCofrinho),
                remaining: moneyString(t.totals.remaining)
            }
        };
        })
    };
}