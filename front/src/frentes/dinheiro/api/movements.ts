import { apiFetch } from '../../../lib/http';
import type { Movement } from '../../../lib/types/finance';
import { movementDate, toLocalDateInputValue } from '../../../lib/period';

export function movementToApiDate(dateInput: string) {
    const d = new Date(`${dateInput}T12:00:00`);
    return { seconds: Math.floor(d.getTime() / 1000) };
}

export function movementFromFormDate(m: Movement | null): string {
    if (!m?.date) return toLocalDateInputValue(new Date());
    const d = movementDate(m);
    if (Number.isNaN(d.getTime())) return toLocalDateInputValue(new Date());
    return toLocalDateInputValue(d);
}

function writeHeaders(revision?: number, idempotencyKey?: string): HeadersInit | undefined {
    const h: Record<string, string> = {};
    if (revision != null && Number.isFinite(revision)) {
        h['If-Match'] = String(Math.floor(revision));
    }
    if (idempotencyKey?.trim()) {
        h['Idempotency-Key'] = idempotencyKey.trim();
    }
    return Object.keys(h).length ? h : undefined;
}

export type GainFormPayload = {
    description: string;
    amount: number;
    accountId: string;
    category: string;
    subcategory?: string | null;
    date: string;
    isPaid: boolean;
    isRecurring?: boolean;
    recurrenceEditScope?: 'one' | 'future' | 'all';
    /** Ao gravar linha prevista, manter a série existente. */
    recurrenceGroupId?: string | null;
};

export async function createGain(payload: GainFormPayload, opts?: { idempotencyKey?: string }) {
    const { recurrenceGroupId, ...rest } = payload;
    return apiFetch('/api/gains', {
        method: 'POST',
        headers: writeHeaders(undefined, opts?.idempotencyKey),
        body: JSON.stringify({
            ...rest,
            date: movementToApiDate(payload.date),
            isRecurring: payload.isRecurring ? true : undefined,
            ...(recurrenceGroupId ? { recurrenceGroupId } : {})
        })
    });
}

export async function updateGain(
    id: string,
    payload: GainFormPayload,
    opts?: { revision?: number }
) {
    return apiFetch(`/api/gains/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: writeHeaders(opts?.revision),
        body: JSON.stringify({
            ...payload,
            date: movementToApiDate(payload.date)
        })
    });
}

export async function deleteGain(id: string, opts?: { revision?: number }) {
    return apiFetch(`/api/gains/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: writeHeaders(opts?.revision)
    });
}

export type ExpenseFormPayload = {
    description: string;
    amount: number;
    accountId: string;
    category: string;
    subcategory?: string | null;
    date: string;
    isPaid: boolean;
    installmentCount?: number;
    cashOutConfirmedPeriods?: string | null;
    cashOutPaidOn?: string | null;
    recurringMonthly?: boolean;
    isFixed?: boolean;
    isCofrinho?: boolean;
    splitRequestId?: string;
    tripId?: string | null;
    tripExpenseId?: string | null;
    paidFromCofrinho?: boolean;
    /** `one` | `future` | `all` — só quando a saída pertence a `recurrenceGroupId`. */
    recurrenceEditScope?: 'one' | 'future' | 'all';
    /** Projeção de um mês futuro: a troca de cartão começa neste dia, sem alterar a cobrança já lançada. */
    seriesAccountFrom?: string | null;
    /** Limita série «Recorrente mensal» na criação (YYYY-MM-DD). */
    seriesEndDate?: string | null;
};

export async function createExpense(payload: ExpenseFormPayload, opts?: { idempotencyKey?: string }) {
    const { splitRequestId, ...rest } = payload;
    return apiFetch('/api/expenses', {
        method: 'POST',
        headers: writeHeaders(undefined, opts?.idempotencyKey),
        body: JSON.stringify({
            ...rest,
            date: movementToApiDate(payload.date),
            ...(splitRequestId ? { splitRequestId } : {})
        })
    });
}

export async function updateExpense(
    id: string,
    payload: ExpenseFormPayload,
    opts?: { revision?: number }
) {
    return apiFetch(`/api/expenses/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: writeHeaders(opts?.revision),
        body: JSON.stringify({
            ...payload,
            date: movementToApiDate(payload.date)
        })
    });
}

export async function deleteExpense(id: string, opts?: { revision?: number }) {
    return apiFetch(`/api/expenses/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: writeHeaders(opts?.revision)
    });
}

export async function patchGainsBatch(ids: string[], patch: Record<string, unknown>) {
    return apiFetch('/api/gains/batch', { method: 'PATCH', body: JSON.stringify({ ids, patch }) });
}

export async function patchExpensesBatch(ids: string[], patch: Record<string, unknown>) {
    return apiFetch('/api/expenses/batch', { method: 'PATCH', body: JSON.stringify({ ids, patch }) });
}

export async function confirmExpenseCashOut(expenseId: string, periodKey: string) {
    return apiFetch(`/api/expenses/${encodeURIComponent(expenseId)}/confirm-cash-out`, {
        method: 'POST',
        body: JSON.stringify({ periodKey })
    });
}