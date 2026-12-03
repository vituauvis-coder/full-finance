/**
 * Regras puras para importar transações Pluggy como saídas pendentes.
 */

/** @param {number} year @param {number} monthIndex 0–11 */
export function civilMonthDateRangeIso(year, monthIndex) {
    const y = Number(year);
    const mi = Math.min(11, Math.max(0, Number(monthIndex)));
    if (!Number.isFinite(y) || y < 1970 || y > 2100) {
        return null;
    }
    const lastDay = new Date(y, mi + 1, 0).getDate();
    const mm = String(mi + 1).padStart(2, '0');
    return {
        dateFrom: `${y}-${mm}-01`,
        dateTo: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`
    };
}

/** @param {Record<string, unknown>} tx */
export function pluggyTransactionIsExpenseOutflow(tx) {
    const type = String(tx?.type ?? '').toUpperCase();
    if (type === 'CREDIT') return false;
    if (type === 'DEBIT') return true;
    const amt = Number(tx?.amount);
    if (!Number.isFinite(amt)) return false;
    return amt < 0;
}

/** @param {Record<string, unknown>} tx */
export function pluggyTransactionAmountPositive(tx) {
    const amt = Number(tx?.amount);
    return Math.abs(Number.isFinite(amt) ? amt : 0);
}

/** @param {Record<string, unknown>} tx */
export function pluggyTransactionDescription(tx) {
    const merchant = tx?.merchant && typeof tx.merchant === 'object' ? tx.merchant : null;
    const merchantName =
        merchant && 'name' in merchant && merchant.name != null
            ? String(merchant.name).trim()
            : '';
    const desc = String(tx?.description ?? '').trim();
    if (desc) return desc;
    if (merchantName) return merchantName;
    return 'Saída bancária';
}

/** @param {Record<string, unknown>} tx */
export function pluggyTransactionDate(tx) {
    const raw = tx?.date;
    if (raw == null) return null;
    const d = new Date(String(raw));
    if (Number.isNaN(d.getTime())) return null;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

/** @param {Record<string, unknown>} tx */
export function pluggyTransactionExternalRef(tx) {
    const id = tx?.id != null ? String(tx.id).trim() : '';
    if (!id) return null;
    return `pluggy:${id}`;
}