import {
    installmentCount,
    normalizePaymentMethod,
    paidFromCofrinho as expensePaidFromCofrinho
} from './trip-expense-payment.js';

import { isCreditCardType } from '../dinheiro/account-type.js';

export const FINANCE_TRIP_CATEGORY = 'Viagens';

const SUBCATEGORY_BY_TRIP_CAT = {
    hospedagem: 'Hospedagem',
    comida: 'Comida',
    transporte: 'Transportes',
    passeios: 'Passeios',
    extras: 'Extras',
    documentos: 'Documentos'
};

/** Rótulo interno do orçamento da ficha (hospedagem, documentos…). */
export function tripExpenseSubcategory(tripExpense) {
    const id = tripExpense?.category ?? 'extras';
    return SUBCATEGORY_BY_TRIP_CAT[id] || String(id);
}

/**
 * Subcategoria no Dinheiro = nome da viagem (mesmo valor para qualquer membro da casa).
 */
export function financeTripSubcategory(tripTitle) {
    const name = String(tripTitle ?? '').trim();
    return name || 'Viagem';
}

/**
 * Campos para espelhar TripExpense em expenses (Dinheiro).
 * Null = incompleto (sem conta/valor) — não sincronizar ainda.
 * - category: sempre "Viagens"
 * - subcategory: nome da viagem
 * - credit_card → cartão (parcelas, isPaid false)
 * - pix (à vista) → conta corrente/poupança (isPaid true)
 * - pix pago do cofrinho da viagem → espelha como `Viagens` + `paidFromCofrinho` (tipo C; não debita conta)
 *
 * @param {object} tripExpense
 * @param {string} tripId
 * @param {{ tripTitle?: string }} [opts]
 */
export function buildFinanceExpenseDraft(tripExpense, tripId, opts = {}) {
    const method = normalizePaymentMethod(tripExpense?.paymentMethod ?? tripExpense?.payment_method);
    if (method !== 'credit_card' && method !== 'pix') return null;

    const accountId = String(tripExpense?.accountId ?? tripExpense?.account_id ?? '').trim();
    const amount = Number(tripExpense?.amount);
    const isPix = method === 'pix';
    const fromCofrinho = isPix && expensePaidFromCofrinho(tripExpense);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    if (!fromCofrinho && !accountId) return null;

    const description =
        String(tripExpense?.description ?? tripExpense?.title ?? '').trim() || 'Gasto da viagem';
    const spent = String(tripExpense?.spentOn ?? '').trim().slice(0, 10);
    const date = spent || new Date().toISOString().slice(0, 10);
    const n = isPix ? 1 : installmentCount(tripExpense);

    return {
        category: FINANCE_TRIP_CATEGORY,
        subcategory: financeTripSubcategory(opts.tripTitle),
        accountId: accountId || null,
        amount,
        description,
        date,
        installmentCount: n,
        isPaid: fromCofrinho ? true : isPix,
        isCofrinho: false,
        paidFromCofrinho: fromCofrinho,
        tripId,
        tripExpenseId: tripExpense.id,
        existingFinanceExpenseId:
            tripExpense?.financeExpenseId ?? tripExpense?.finance_expense_id ?? null
    };
}

function financeDateIso(raw) {
    if (raw == null || raw === '') return new Date().toISOString().slice(0, 10);
    if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw.toISOString().slice(0, 10);
    const s = String(raw).trim();
    const hit = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (hit) return hit[1];
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    return new Date().toISOString().slice(0, 10);
}

/** Espelha uma saída de Saídas (categoria Viagens) numa linha do orçamento da ficha. */
export function buildTripExpenseFromFinance(financeExpense, tripExpenseId) {
    const amount = Number(financeExpense?.amount);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    const id = String(tripExpenseId ?? '').trim();
    if (!id) return null;

    const paidFromCofrinho =
        financeExpense?.paidFromCofrinho === true ||
        financeExpense?.paid_from_cofrinho === true ||
        financeExpense?.paidFromCofrinho === 'true';
    const card = isCreditCardType(financeExpense?.accountType ?? financeExpense?.account_type);
    const installments = card
        ? Math.max(1, Number(financeExpense?.installmentCount ?? financeExpense?.installment_count) || 1)
        : 1;
    const accountId = String(financeExpense?.accountId ?? financeExpense?.account_id ?? '').trim() || null;
    const financeExpenseId = String(financeExpense?.id ?? '').trim() || null;

    return {
        id,
        amount,
        category: 'extras',
        customCategoryId: null,
        description: String(financeExpense?.description ?? '').trim() || 'Gasto da viagem',
        spentOn: financeDateIso(financeExpense?.date),
        paymentMethod: card ? 'credit_card' : 'pix',
        installments,
        accountId,
        account_id: accountId,
        financeExpenseId,
        finance_expense_id: financeExpenseId,
        paidFromCofrinho,
        paid_from_cofrinho: paidFromCofrinho,
        fundingSource: paidFromCofrinho ? 'cofrinho' : undefined
    };
}
