import type { Trip, TripCofrinhoMeta, TripFinanceMovementLine } from '../types';
import type { TripDraft } from '../components/ViagemFicha';

export type TripWorkspaceSnapshot = {
    trip: Trip;
    draft: TripDraft;
    scenarioWinnerId: string | null;
    financeMovements: TripFinanceMovementLine[];
    tripCofrinhoMeta: TripCofrinhoMeta | null;
    serverPayload: Trip['payload'];
};

const byTripId = new Map<string, TripWorkspaceSnapshot>();

export function readTripWorkspaceCache(tripId: string): TripWorkspaceSnapshot | null {
    return byTripId.get(tripId) ?? null;
}

export function writeTripWorkspaceCache(tripId: string, snapshot: TripWorkspaceSnapshot): void {
    byTripId.set(tripId, snapshot);
}

export function clearTripWorkspaceCache(tripId: string): void {
    byTripId.delete(tripId);
}