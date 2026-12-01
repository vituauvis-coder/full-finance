import { fetchTrip, saveTrip } from '../../viagens/api/trips';
import type { TripCheckItem } from '../../viagens/types';
import { parseTripChecklistTaskId } from '../domain/tripChecklistTasks';

function persistTripChecks(
    tripId: string,
    trip: Awaited<ReturnType<typeof fetchTrip>>['trip'],
    checks: TripCheckItem[]
) {
    return saveTrip(tripId, {
        title: trip.title,
        startsOn: trip.startsOn ?? null,
        endsOn: trip.endsOn ?? null,
        statusOverride: trip.statusOverride ?? null,
        budgetCaps: trip.budgetCaps ?? {},
        payload: { ...trip.payload, checks }
    });
}

export async function updateTripChecklistFromLifeTask(
    taskId: string,
    patch: {
        title?: string;
        done?: boolean;
        dueDate?: string | null;
        description?: string;
        subtasks?: { id: string; title: string; done: boolean }[];
    }
) {
    const ref = parseTripChecklistTaskId(taskId);
    if (!ref) throw new Error('Item de viagem inválido');

    const data = await fetchTrip(ref.tripId);
    const trip = data.trip;
    const checks = (trip.payload?.checks ?? []).map((c): TripCheckItem => {
        if (c.id !== ref.checkId) return c;
        const next: TripCheckItem = { ...c };
        if (patch.title !== undefined) next.title = patch.title;
        if (patch.done !== undefined) {
            next.done = patch.done;
            next.completed = patch.done;
        }
        if (patch.dueDate !== undefined) {
            const due = patch.dueDate;
            next.dueOn = due;
            next.due_on = due;
        }
        if (patch.description !== undefined) next.notes = patch.description;
        if (patch.subtasks !== undefined) next.subtasks = patch.subtasks;
        return next;
    });

    await persistTripChecks(ref.tripId, trip, checks);
}

export async function createTripChecklistItem(
    tripId: string,
    patch: {
        title: string;
        done?: boolean;
        dueDate?: string | null;
        description?: string;
        subtasks?: { id: string; title: string; done: boolean }[];
    }
) {
    const data = await fetchTrip(tripId);
    const trip = data.trip;
    const id = crypto.randomUUID();
    const done = Boolean(patch.done);
    const item: TripCheckItem = {
        id,
        title: patch.title,
        done,
        completed: done,
        notes: patch.description?.trim() || undefined,
        dueOn: patch.dueDate ?? null,
        due_on: patch.dueDate ?? null,
        subtasks: patch.subtasks
    };
    const checks = [...(trip.payload?.checks ?? []), item];
    await persistTripChecks(tripId, trip, checks);
    return id;
}

export async function deleteTripChecklistItem(taskId: string) {
    const ref = parseTripChecklistTaskId(taskId);
    if (!ref) throw new Error('Item de viagem inválido');

    const data = await fetchTrip(ref.tripId);
    const trip = data.trip;
    const checks = (trip.payload?.checks ?? []).filter((c) => c.id !== ref.checkId);
    await persistTripChecks(ref.tripId, trip, checks);
}