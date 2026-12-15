import { movementDateToJsDate } from './movement-date.js';

/** Linhas expandidas na lista (`id::inst-…`) usam o id da compra para splits. */
export function expenseIdForSplitLookup(movementOrId) {
    const id =
        movementOrId != null && typeof movementOrId === 'object'
            ? String(movementOrId.id ?? '')
            : String(movementOrId ?? '');
    const sep = id.indexOf('::inst-');
    if (sep >= 0) return id.slice(0, sep);
    return id;
}

export function installmentSplitPeriodKeyMatches(splitPeriodKey, rowPeriodKey) {
    const sk = String(splitPeriodKey ?? '').trim();
    const rk = String(rowPeriodKey ?? '').trim();
    if (!sk || !rk) return false;
    if (sk === rk) return true;
    if (sk.length === 7 && /^\d{4}-\d{2}$/.test(sk) && rk.startsWith(`${sk}-`)) return true;
    if (rk.length === 7 && /^\d{4}-\d{2}$/.test(rk) && sk.startsWith(`${rk}-`)) return true;
    return false;
}

/**
 * No extrato, rateio do lançamento inteiro parcelado aparece como a parte de uma parcela.
 * O valor gravado é a soma (parte mensal × N); metade de uma parcela fica como parcela.
 */
export function pendingSplitLedgerShareAmount(split, expense) {
    const amount = Number(split?.amount) || 0;
    const n = Math.max(
        1,
        parseInt(String(split?.sourceInstallmentCount ?? expense?.installmentCount ?? '1'), 10) || 1
    );
    if (normalizeSplitScope(split?.splitScope) === 'FULL_EXPENSE' && n >= 2) {
        return Math.round((amount / n) * 100) / 100;
    }
    return amount;
}

export function normalizeSplitScope(raw) {
    const scope = String(raw ?? 'FULL_EXPENSE').trim().toUpperCase();
    return scope === 'INSTALLMENT' ? 'INSTALLMENT' : 'FULL_EXPENSE';
}

export function isAcceptedSettledSplitRequest(split) {
    if (!split) return false;
    const st = String(split.status ?? '').trim().toUpperCase();
    // Compatibilidade: em versões antigas não havia `isSettled`, e em algumas bases o campo pode
    // existir porém não ter sido backfilled para registros já aceitos.
    // Regra prática atual: split aceito já impacta o líquido.
    return st === 'ACCEPTED';
}

/** Estorno de split persistido (categoria Reembolsos). Usado no ledger de caixa; não excluir do card Entradas se recebido. */
export function isSplitReimbursementGain(gain) {
    if (!gain) return false;
    if (!gain.relatedExpenseId) return false;
    const cat = String(gain.category ?? '').trim().toLowerCase();
    const desc = String(gain.description ?? '').trim().toLowerCase();
    if (cat !== 'reembolsos') return false;
    // Compatibilidade: versões antigas salvaram "Extorno ..." (com X); corrigimos para "Estorno ..." (com S).
    // Também há descrições por parcela ("... parcela YYYY-MM ...").
    return (
        desc.startsWith('estorno parcial') ||
        desc.startsWith('extorno parcial') ||
        desc.startsWith('estorno parcela') ||
        desc.startsWith('extorno parcela')
    );
}

function acceptedForExpense(expenseId, splitRequests) {
    const eid = expenseIdForSplitLookup(expenseId);
    if (!eid) return [];
    return (splitRequests || []).filter(
        (s) =>
            isAcceptedSettledSplitRequest(s) &&
            expenseIdForSplitLookup(s.sourceExpenseId ?? s.sourceExpense?.id) === eid
    );
}

export function sumAcceptedSettledFullSplitForExpense(expenseId, splitRequests) {
    return acceptedForExpense(expenseId, splitRequests)
        .filter((s) => normalizeSplitScope(s.splitScope) === 'FULL_EXPENSE')
        .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
}

/**
 * Soma a parte FULL aceita: primeiro pelo id da saída; se zero, qualquer split FULL cuja
 * origem seja outra linha com o mesmo `recurrenceGroupId` (série de meses com o mesmo empréstimo).
 * O `amount` do pedido é a mesma metade mês a mês.
 */
export function sumAcceptedSettledFullSplitForRelatedExpense(expense, splitRequests, allUserExpenses = null) {
    const direct = sumAcceptedSettledFullSplitForExpense(expense?.id, splitRequests);
    if (direct > 0) return direct;
    if (!allUserExpenses?.length) return 0;
    const gid = expense?.recurrenceGroupId && String(expense.recurrenceGroupId).trim();
    if (!gid) return 0;
    const groupIds = new Set(
        allUserExpenses
            .filter((e) => e && String((e.recurrenceGroupId || '')) === gid)
            .map((e) => String(e.id))
    );
    if (!groupIds.size) return 0;
    let fromSeries = 0;
    for (const s of splitRequests || []) {
        if (!isAcceptedSettledSplitRequest(s) || normalizeSplitScope(s.splitScope) !== 'FULL_EXPENSE') {
            continue;
        }
        if (groupIds.has(expenseIdForSplitLookup(s.sourceExpenseId ?? s.sourceExpense?.id))) {
            fromSeries += Number(s.amount) || 0;
        }
    }
    return fromSeries;
}

export function sumAcceptedSettledInstallmentSplitTotalForExpense(expenseId, splitRequests) {
    return acceptedForExpense(expenseId, splitRequests)
        .filter((s) => normalizeSplitScope(s.splitScope) === 'INSTALLMENT')
        .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
}

export function sumAcceptedSettledInstallmentSplitForExpenseMonth(
    expenseId,
    monthKey,
    splitRequests
) {
    const mk = String(monthKey ?? '');
    return acceptedForExpense(expenseId, splitRequests)
        .filter((s) => normalizeSplitScope(s.splitScope) === 'INSTALLMENT')
        .filter((s) => installmentSplitPeriodKeyMatches(s.targetPeriodKey, mk))
        .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
}

export function sumAcceptedSettledInstallmentSplitThroughMonth(expenseId, monthKey, splitRequests) {
    const mk = String(monthKey ?? '');
    return acceptedForExpense(expenseId, splitRequests)
        .filter((s) => normalizeSplitScope(s.splitScope) === 'INSTALLMENT')
        .filter((s) => String(s.targetPeriodKey ?? '') <= mk)
        .reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
}

/**
 * Pedido FULL aceito com ~metade de uma parcela (comum em empréstimo) foi salvo como total
 * do contrato; na prática a intenção é descontar essa parte em cada mensalidade.
 */
export function fullSplitActsLikeMonthlyShare(expense, fullSplit) {
    const grossTotal = Number(expense?.amount) || 0;
    const n = Math.max(1, parseInt(String(expense?.installmentCount ?? '1'), 10) || 1);
    const amount = Number(fullSplit) || 0;
    if (n < 2 || amount <= 0 || grossTotal <= 0) return false;
    const per = grossTotal / n;
    if (amount > per * 1.02) return false;
    const ratio = amount / per;
    return ratio >= 0.45 && ratio <= 0.55;
}

export function getNetExpenseTotalAmount(expense, splitRequests, allUserExpenses = null) {
    const total = Number(expense?.amount) || 0;
    const fullSplit = sumAcceptedSettledFullSplitForRelatedExpense(
        expense,
        splitRequests,
        allUserExpenses
    );
    const instSplit = sumAcceptedSettledInstallmentSplitTotalForExpense(expense?.id, splitRequests);
    return Math.max(0, total - fullSplit - instSplit);
}

export function applySplitNetToContribution(
    expense,
    monthKey,
    baseContribution,
    splitRequests,
    allUserExpenses = null
) {
    let value = Number(baseContribution) || 0;
    if (value <= 0) return 0;
    const grossTotal = Number(expense?.amount) || 0;
    const n = Math.max(1, parseInt(String(expense?.installmentCount ?? '1'), 10) || 1);
    const fullSplit = sumAcceptedSettledFullSplitForRelatedExpense(
        expense,
        splitRequests,
        allUserExpenses
    );
    if (grossTotal > 0 && n >= 2 && fullSplit > 0 && fullSplitActsLikeMonthlyShare(expense, fullSplit)) {
        value = Math.max(0, value - fullSplit);
        value -= sumAcceptedSettledInstallmentSplitForExpenseMonth(
            expense?.id,
            monthKey,
            splitRequests
        );
        return Math.max(0, value);
    }
    if (grossTotal > 0) {
        const fullNet = Math.max(0, grossTotal - fullSplit);
        value *= fullNet / grossTotal;
    }
    value -= sumAcceptedSettledInstallmentSplitForExpenseMonth(expense?.id, monthKey, splitRequests);
    return Math.max(0, value);
}

export function movementMonthKey(dateLike) {
    const d = movementDateToJsDate(dateLike);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
