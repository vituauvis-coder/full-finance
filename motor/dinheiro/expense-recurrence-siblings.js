function truthyFixed(expense) {
    const f = expense?.isFixed ?? expense?.is_fixed;
    return f === true || f === 'true' || f === 1 || f === '1';
}

export function expenseInstallmentCountOne(expense) {
    const n = Math.max(1, parseInt(String(expense?.installmentCount ?? expense?.installment_count ?? '1'), 10) || 1);
    return n;
}

/** Identifica lançamentos «espelho» mensais sem `recurrence_group_id` (ex. divisões antigas, fixas manuais). */
export function expenseLegacySeriesFingerprint(expense) {
    if (!expense) return '';
    if (expenseInstallmentCountOne(expense) >= 2) return '';
    return [
        String(expense.description ?? '').trim(),
        String(expense.category ?? '').trim(),
        String(expense.subcategory ?? '').trim(),
        String(expense.accountId ?? expense.account_id ?? '').trim(),
        truthyFixed(expense) ? '1' : '0'
    ].join('\u0001');
}

export function expenseHasRecurrenceGroup(expense) {
    const gid = expense?.recurrenceGroupId ?? expense?.recurrence_group_id;
    return gid != null && String(gid).trim() !== '';
}

/**
 * Mostrar «Só esta / próximas / todas» na edição?
 * @param {object| null} expense
 * @param {object[] | null | undefined} peerExpenses — mesma lista do usuário (ex. todas as saídas carregadas)
 */
/**
 * Todos os meses da mesma série (grupo formal ou espelhos legados), ordenados por data.
 * Não usa quando o contrato já tem `installmentCount` ≥ 2 (um lançamento, N parcelas).
 */
export function expenseRecurrenceSeriesPeers(expense, peerExpenses) {
    if (!expense || !Array.isArray(peerExpenses) || peerExpenses.length === 0) return [];
    if (expenseInstallmentCountOne(expense) >= 2) return [];

    let peers;
    if (expenseHasRecurrenceGroup(expense)) {
        const gid = String(expense.recurrenceGroupId ?? expense.recurrence_group_id ?? '').trim();
        if (!gid) return [];
        peers = peerExpenses.filter(
            (row) =>
                row &&
                String(row.recurrenceGroupId ?? row.recurrence_group_id ?? '').trim() === gid
        );
    } else {
        const fp = expenseLegacySeriesFingerprint(expense);
        if (!fp) return [];
        peers = peerExpenses.filter((row) => row && expenseLegacySeriesFingerprint(row) === fp);
    }
    if (peers.length < 2) return [];
    peers.sort((a, b) => {
        const ta = Date.parse(String(a.date ?? '').slice(0, 10)) || 0;
        const tb = Date.parse(String(b.date ?? '').slice(0, 10)) || 0;
        return ta - tb;
    });
    return peers;
}

export function expenseAllowsRecurrenceEditScope(expense, peerExpenses) {
    if (!expense) return false;
    if (expenseInstallmentCountOne(expense) >= 2) return false;
    if (expenseHasRecurrenceGroup(expense)) return true;
    if (expense.recurringMonthly === true) return true;
    if (truthyFixed(expense)) return true;
    const fp = expenseLegacySeriesFingerprint(expense);
    if (!fp) return false;
    let others = 0;
    for (const row of peerExpenses || []) {
        if (!row || String(row.id) === String(expense.id)) continue;
        if (expenseLegacySeriesFingerprint(row) === fp) others += 1;
    }
    return others >= 1;
}
