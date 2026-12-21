import { isOwnMovementsOnlyWriteSession } from './client-write-channel.js';
import { httpError } from './movement-write-auth.js';

/** V0.2 write: apenas lançamentos avulsos (sem série, rateio, cofrinho, parcelas, viagem). */
export function assertMvpStandaloneGainWrite(req, body, existing = null) {
    if (!isOwnMovementsOnlyWriteSession(req)) return;
    if (existing?.recurrenceGroupId || body?.recurrenceGroupId) {
        throw httpError(400, 'Série recorrente não suportada neste cliente', 'MVP_STANDALONE_ONLY');
    }
    if (body?.isRecurring || body?.recurringMonthly) {
        throw httpError(400, 'Recorrência não suportada neste cliente', 'MVP_STANDALONE_ONLY');
    }
    if (existing?.relatedExpenseId) {
        throw httpError(400, 'Entrada vinculada a despesa não suportada', 'MVP_STANDALONE_ONLY');
    }
}

export function assertMvpStandaloneExpenseWrite(req, body, existing = null) {
    if (!isOwnMovementsOnlyWriteSession(req)) return;
    const rec = existing?.recurrenceGroupId ?? body?.recurrenceGroupId;
    if (rec != null && String(rec).trim() !== '') {
        throw httpError(400, 'Série não suportada neste cliente', 'MVP_STANDALONE_ONLY');
    }
    if (body?.recurringMonthly === true || body?.isRecurring === true) {
        throw httpError(400, 'Recorrência não suportada neste cliente', 'MVP_STANDALONE_ONLY');
    }
    if (body?.isCofrinho || existing?.isCofrinho) {
        throw httpError(400, 'Cofrinho não suportado neste cliente', 'MVP_STANDALONE_ONLY');
    }
  const inst = Number(body?.installmentCount ?? existing?.installmentCount ?? 1);
    if (Number.isFinite(inst) && inst > 1) {
        throw httpError(400, 'Parcelamento não suportado neste cliente', 'MVP_STANDALONE_ONLY');
    }
    if (body?.splitRequestId || existing?.splitRequestId) {
        throw httpError(400, 'Rateio não suportado neste cliente', 'MVP_STANDALONE_ONLY');
    }
    if (body?.tripId || existing?.tripId) {
        throw httpError(400, 'Viagem não suportada neste cliente', 'MVP_STANDALONE_ONLY');
    }
}

export function assertMvpStandaloneGainDelete(req, existing) {
    if (!existing) return;
    assertMvpStandaloneGainWrite(req, {}, existing);
}

export function assertMvpStandaloneExpenseDelete(req, existing) {
    if (!existing) return;
    assertMvpStandaloneExpenseWrite(req, {}, existing);
}