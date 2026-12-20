import type { Movement } from '../../lib/types/finance';
import type { CofrinhoBucket } from '../dinheiro/domain/cofrinhoAggregations';
import type { CofrinhoTripPayloadOutflow } from '../dinheiro/domain/cofrinhoLedgerRows';
import { mergeTripFinanceView } from '@motor/viagens/trip-finance-household.js';
import { tripCofrinhoTotalsFromFinance } from '@motor/viagens/trip-cofrinho-finance.js';

export type CofrinhoTripFinanceLine = {
    id: string;
    ledgerKind: string;
    amount: number;
    tripExpenseId?: string | null;
    description?: string;
    date?: string | null;
    source?: string;
};

export type OfficialTripFinanceView = {
    lines?: {
        id?: string;
        ledgerKind?: string;
        amount?: number;
        tripExpenseId?: string | null;
        description?: string;
        date?: string | null;
        source?: string;
    }[];
};

function mapFinanceLines(
    lines: OfficialTripFinanceView['lines'] | undefined
): CofrinhoTripFinanceLine[] {
    return (lines ?? [])
        .filter((l) => {
            const k = String(l.ledgerKind ?? '').trim();
            return k === 'aporte' || k === 'gasto_cofrinho';
        })
        .map((l) => ({
            id: String(l.id ?? ''),
            ledgerKind: String(l.ledgerKind ?? ''),
            amount: Number(l.amount) || 0,
            tripExpenseId: l.tripExpenseId ?? null,
            description: l.description ?? '',
            date: l.date ?? null,
            source: l.source
        }));
}

/** Fallback bundle-only (testes); produção usa `listTripFinanceMovementsReadOnly`. */
function householdForTrip(expenses: Movement[], tripId: string): Movement[] {
    const id = String(tripId ?? '').trim();
    if (!id) return [];
    return (expenses ?? []).filter((e) => String(e.tripId ?? '').trim() === id);
}

function payloadForTrip(tripPayload: CofrinhoTripPayloadOutflow[], tripId: string) {
    return (tripPayload ?? [])
        .filter((t) => String(t.tripId ?? '') === tripId)
        .map((t) => ({
            id: String(t.tripExpenseId ?? ''),
            amount: Number(t.amount) || 0,
            description: t.description ?? ''
        }))
        .filter((p) => p.id);
}

export function buildCofrinhoTripFinanceLinesFromOfficialView(
    view: OfficialTripFinanceView | undefined
): CofrinhoTripFinanceLine[] {
    return mapFinanceLines(view?.lines);
}

export function buildCofrinhoTripFinanceLines(
    tripId: string,
    expenses: Movement[],
    tripPayload: CofrinhoTripPayloadOutflow[]
): CofrinhoTripFinanceLine[] {
    const { lines } = mergeTripFinanceView({
        householdExpenses: householdForTrip(expenses, tripId),
        payloadExpenses: payloadForTrip(tripPayload, tripId)
    });
    return mapFinanceLines(lines);
}

export type TripFinanceByTripId = Record<string, OfficialTripFinanceView | null>;

export function buildCofrinhoTripFinanceSummaries(
    buckets: CofrinhoBucket[],
    expenses: Movement[],
    tripPayload: CofrinhoTripPayloadOutflow[],
    tripFinanceByTripId?: TripFinanceByTripId,
    officialTripFinanceOnly = false
): {
    tripId: string;
    bucketId?: string;
    financeLines: CofrinhoTripFinanceLine[];
    totals: ReturnType<typeof tripCofrinhoTotalsFromFinance>;
}[] {
    const tripIds = new Set(
        buckets
            .map((b) => String(b.tripId ?? '').trim())
            .filter(Boolean)
    );
    const out = [];
    for (const tripId of tripIds) {
        const useOfficial = officialTripFinanceOnly || tripFinanceByTripId !== undefined;
        if (useOfficial) {
            if (!tripFinanceByTripId || !(tripId in tripFinanceByTripId)) continue;
            if (tripFinanceByTripId[tripId] === null) continue;
        }
        const official = tripFinanceByTripId?.[tripId];
        const financeLines =
            useOfficial && official
                ? buildCofrinhoTripFinanceLinesFromOfficialView(official)
                : useOfficial
                  ? []
                  : buildCofrinhoTripFinanceLines(tripId, expenses, tripPayload);
        const totals = tripCofrinhoTotalsFromFinance(financeLines);
        const bucketId = buckets.find((b) => String(b.tripId ?? '') === tripId)?.id;
        out.push({
            tripId,
            bucketId: bucketId ? String(bucketId) : undefined,
            financeLines,
            totals
        });
    }
    return out;
}