/**
 * Fase 5.1 — leitura canônica Cofrinhos (+ vínculo viagem via payload e motores).
 */
import type { FinanceData, Movement } from '../../lib/types/finance';
import type { CofrinhoApplication, CofrinhoBucket } from '../dinheiro/domain/cofrinhoAggregations';
import { cofrinhoExpensesForUser } from '../dinheiro/domain/cofrinhoExpenseScope';
import type { CofrinhoTripPayloadOutflow } from '../dinheiro/domain/cofrinhoLedgerRows';
import { computeCofrinhoLedgerNetThroughMonth } from '../dinheiro/domain/cofrinhoLedgerNet';
import { listCofrinhoPoolPendingByMonth, totalCofrinhoPoolPending } from '../dinheiro/domain/cofrinhoPending';
import { cofrinhoBucketRegisteredYield, cofrinhoHeroSummary } from '../dinheiro/domain/cofrinhoSummaryStats';
import type { CofrinhoMonthlyBalance } from '../dinheiro/domain/cofrinhoMonthlyBalances';
import { tripCofrinhoTotalsFromFinance } from '@motor/viagens/trip-cofrinho-finance.js';

export const COFRINHO_READ_PRESENTATION_VERSION = 1 as const;

export type BuildCofrinhoReadParams = {
    userId: string;
    throughYearMonth?: string;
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

function readMonthlyBalances(data: FinanceData): CofrinhoMonthlyBalance[] {
    return data.cofrinhoMonthlyBalances ?? [];
}

function readTripPayload(data: FinanceData): CofrinhoTripPayloadOutflow[] {
    return data.cofrinhoTripPayloadOutflows ?? [];
}

export type CofrinhoReadPresentation = {
    meta: {
        version: typeof COFRINHO_READ_PRESENTATION_VERSION;
        scope: 'user-expenses';
        throughYearMonth: string;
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
        userId: string;
        tripId?: string;
        netContributed: string;
        registeredYield: string;
        netWithYield: string;
    }[];
    trips: {
        tripId: string;
        bucketId?: string;
        financeLines: { ledgerKind: string; amount: string }[];
        totals: { aportes: string; gastosCofrinho: string; remaining: string };
    }[];
};

export function buildCofrinhoReadPresentation(
    data: FinanceData,
    params: BuildCofrinhoReadParams
): CofrinhoReadPresentation {
    const userId = String(params.userId ?? data.userProfile?.id ?? '').trim();
    const throughYearMonth = String(params.throughYearMonth ?? '9999-12').trim();
    const buckets = readBuckets(data);
    const applications = readApplications(data);
    const monthlyBalances = readMonthlyBalances(data);
    const accounts = data.userAccounts ?? [];
    const tripPayload = readTripPayload(data);
    const expenses = cofrinhoExpensesForUser(data.userExpenses ?? [], userId);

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
        const net = computeCofrinhoLedgerNetThroughMonth({
            bucketId: bucket.id,
            throughYearMonth,
            buckets,
            applications,
            expenses,
            accounts,
            tripPayloadOutflows: tripPayload
        });
        const yieldRegistered = cofrinhoBucketRegisteredYield(bucket.id, monthlyBalances);
        return {
            id: String(bucket.id),
            name: String(bucket.name ?? ''),
            kind: String(bucket.kind ?? ''),
            userId: String(bucket.userId ?? ''),
            tripId: bucket.tripId ? String(bucket.tripId) : undefined,
            netContributed: moneyString(net),
            registeredYield: moneyString(yieldRegistered),
            netWithYield: moneyString(Math.max(0, net + yieldRegistered))
        };
    });

    const trips = buildAuthorizedTripFinance(data, buckets, expenses);

    return {
        meta: {
            version: COFRINHO_READ_PRESENTATION_VERSION,
            scope: 'user-expenses',
            throughYearMonth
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
        trips
    };
}

function buildAuthorizedTripFinance(
    data: FinanceData,
    buckets: CofrinhoBucket[],
    expenses: Movement[]
): CofrinhoReadPresentation['trips'] {
    const tripIds = new Set(
        buckets.map((b) => (b.tripId ? String(b.tripId) : '')).filter(Boolean)
    );
    const out: CofrinhoReadPresentation['trips'] = [];
    for (const tripId of tripIds) {
        const lines = expenses
            .filter((e) => String(e.tripId ?? '') === tripId)
            .map((e) => ({
                ledgerKind: movementCofrinhoLedgerKind(e),
                amount: moneyString(Number(e.amount) || 0)
            }));
        const totals = tripCofrinhoTotalsFromFinance(
            lines.map((l) => ({ ledgerKind: l.ledgerKind, amount: Number(l.amount) }))
        );
        const bucketId = buckets.find((b) => String(b.tripId ?? '') === tripId)?.id;
        out.push({
            tripId,
            bucketId: bucketId ? String(bucketId) : undefined,
            financeLines: lines,
            totals: {
                aportes: moneyString(totals.aportes),
                gastosCofrinho: moneyString(totals.gastosCofrinho),
                remaining: moneyString(totals.remaining)
            }
        });
    }
    return out;
}

function movementCofrinhoLedgerKind(e: Movement): string {
    if (e.paidFromCofrinho) return 'gasto_cofrinho';
    if (e.isCofrinho || String(e.category ?? '').toLowerCase().includes('cofrinho')) return 'aporte';
    return 'outro';
}