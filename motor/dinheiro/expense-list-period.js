import { isCreditCardType } from './account-type.js';
import {
    getInstallmentDueDates,
    getLoanInstallmentDueDates,
    isCardFaturaLinkedSubscription
} from './credit-installments.js';
import { isLoanExpense } from './loan-expense.js';
import { movementCivilDate, movementDateToJsDate } from './movement-date.js';

function monthOrdinal(d) {
    return d.getFullYear() * 12 + d.getMonth();
}

/** Um lançamento `recurringMonthly` na conta/cofre: dia do mês repetido a partir da 1ª cobrança. */
export function recurringMonthlyOccurrenceInPeriod(expense, periodStart, periodEnd) {
    if (expense?.recurringMonthly !== true) return null;
    const purchase = movementCivilDate(expense?.date);
    if (Number.isNaN(purchase.getTime())) return null;
    const start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const baseOrd = monthOrdinal(purchase);
    const startOrd = monthOrdinal(start);
    const endOrd = monthOrdinal(end);
    if (endOrd < baseOrd) return null;
    for (let ord = Math.max(startOrd, baseOrd); ord <= endOrd; ord += 1) {
        const y = Math.floor(ord / 12);
        const m = ord % 12;
        const lastDay = new Date(y, m + 1, 0).getDate();
        const day = Math.min(purchase.getDate(), lastDay);
        const occ = new Date(y, m, day, 12, 0, 0, 0);
        if (occ >= start && occ <= end) return occ;
    }
    return null;
}

/** Fechamento + vencimento do cartão (fechamento padrão dia 1 se só houver vencimento). */
export function resolveCreditBillingDays(account) {
    const dueDay = account?.dueDay ?? account?.dueDate;
    let closeDay = account?.closeDay ?? account?.closingDay;
    if (dueDay == null && closeDay == null) return { closeDay: null, dueDay: null };
    if (closeDay == null) closeDay = 1;
    return { closeDay, dueDay };
}

/** Parcelas (≥2) e avulsos usam vencimento; assinaturas usam competência na lista (ver abaixo). */
export function expenseUsesCardChargeCivilMonth(expense) {
    return isCardFaturaLinkedSubscription(expense);
}

/** Assinatura 1x no cartão: entra na fatura do mês da cobrança, não do vencimento seguinte. */
function expenseCardSubscriptionListedByChargeMonth(expense, account) {
    return !!(account && isCreditCardType(account.type) && isCardFaturaLinkedSubscription(expense));
}

export function creditInstallmentDueDatesForList(expense, account) {
    if (!account || !isCreditCardType(account.type)) return [];
    if (expenseUsesCardChargeCivilMonth(expense)) return [];
    const { closeDay, dueDay } = resolveCreditBillingDays(account);
    if (dueDay == null) return [];
    const n = Math.max(1, parseInt(String(expense?.installmentCount ?? '1'), 10) || 1);
    const purchase = movementDateToJsDate(expense?.date);
    return getInstallmentDueDates(purchase, n, closeDay, dueDay);
}

/**
 * Data exibida na lista / fatura: compra no cartão; assinatura = vencimento da fatura.
 * O filtro do mês continua em {@link expenseMatchesListPeriod} (vencimento da parcela).
 */
export function expenseListDisplayLabelDate(expense, account, periodStart, periodEnd) {
    if (account && isCreditCardType(account.type)) {
        if (expenseCardSubscriptionListedByChargeMonth(expense, account)) {
            const purchase = movementCivilDate(expense?.date);
            if (!Number.isNaN(purchase.getTime())) {
                const { closeDay, dueDay } = resolveCreditBillingDays(account);
                if (dueDay != null) {
                    const dues = getInstallmentDueDates(
                        movementDateToJsDate(expense?.date),
                        1,
                        closeDay,
                        dueDay
                    );
                    if (dues[0] && !Number.isNaN(dues[0].getTime())) return dues[0];
                }
            }
            return !Number.isNaN(purchase.getTime()) ? purchase : movementDateToJsDate(expense?.date);
        }
        const purchase = movementCivilDate(expense?.date);
        if (!Number.isNaN(purchase.getTime())) return purchase;
        const raw = movementDateToJsDate(expense?.date);
        return Number.isNaN(raw.getTime()) ? null : raw;
    }
    const recurringOcc = recurringMonthlyOccurrenceInPeriod(expense, periodStart, periodEnd);
    if (recurringOcc) return recurringOcc;
    const due = expenseListDisplayDueDate(expense, account, periodStart, periodEnd);
    if (due) return due;
    const purchase = movementCivilDate(expense?.date);
    if (Number.isNaN(purchase.getTime())) return null;
    return purchase;
}

/**
 * Dia civil no extrato / calendário quando o lançamento entra no período (competência).
 */
export function expenseLedgerDisplayDate(expense, account, periodStart, periodEnd) {
    const start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
    if (!expenseMatchesListPeriod(expense, account, start, end)) return null;
  return expenseListDisplayLabelDate(expense, account, start, end);
}

/** Vencimento da parcela que cai no período — filtro e status «pago»; não usar só como data exibida no cartão. */
export function expenseListDisplayDueDate(expense, account, periodStart, periodEnd) {
    const start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (expenseCardSubscriptionListedByChargeMonth(expense, account)) {
        const purchase = movementCivilDate(expense?.date);
        if (Number.isNaN(purchase.getTime()) || purchase < start || purchase > end) return null;
        const { closeDay, dueDay } = resolveCreditBillingDays(account);
        if (dueDay != null) {
            const dues = getInstallmentDueDates(
                movementDateToJsDate(expense?.date),
                1,
                closeDay,
                dueDay
            );
            if (dues[0] && !Number.isNaN(dues[0].getTime())) return dues[0];
        }
        return purchase;
    }
    const dueDates = creditInstallmentDueDatesForList(expense, account);
    for (const d of dueDates) {
        if (d >= start && d <= end) return d;
    }

    const n = Math.max(1, parseInt(String(expense?.installmentCount ?? '1'), 10) || 1);
    if (n >= 2 && account && !isCreditCardType(account.type)) {
        const purchase = movementCivilDate(expense?.date);
        if (!Number.isNaN(purchase.getTime())) {
            const loanDues = getLoanInstallmentDueDates(purchase, n);
            for (const d of loanDues) {
                if (d >= start && d <= end) return d;
            }
        }
    }

    return null;
}

/**
 * Saída aparece no período da lista?
 * Cartão: mês do vencimento da parcela (fatura), não o da compra.
 * Demais: data do lançamento; empréstimo parcelado também por vencimento.
 */
export function expenseMatchesListPeriod(expense, account, periodStart, periodEnd) {
    const n = Math.max(1, parseInt(String(expense?.installmentCount ?? '1'), 10) || 1);
    const purchase = movementDateToJsDate(expense?.date);
    if (Number.isNaN(purchase.getTime())) return false;

    const start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;

    if (account && isCreditCardType(account.type)) {
        if (expenseCardSubscriptionListedByChargeMonth(expense, account)) {
            return purchase >= start && purchase <= end;
        }
        const dueDates = creditInstallmentDueDatesForList(expense, account);
        if (dueDates.length > 0) {
            return dueDates.some((d) => d >= start && d <= end);
        }
        return purchase >= start && purchase <= end;
    }

    if (n >= 2 && (!account || !isCreditCardType(account.type))) {
        const dueDates = getLoanInstallmentDueDates(purchase, n);
        if (dueDates.some((d) => d >= start && d <= end)) return true;
    }

    if (n < 2 && expense?.recurringMonthly === true && (!account || !isCreditCardType(account.type))) {
        return recurringMonthlyOccurrenceInPeriod(expense, start, end) != null;
    }

    return purchase >= start && purchase <= end;
}

/**
 * Limites efetivos da lista: `dateFrom`/`dateTo` do drawer sobrescrevem o período civil.
 * Sempre combinar com `expenseMatchesListPeriod` — nunca filtrar cartão só pela data da compra.
 */
export function resolveExpenseListBounds(periodStart, periodEnd, dateFrom, dateTo) {
    let start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    let end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (dateFrom) {
        const from = new Date(`${dateFrom}T00:00:00`);
        if (!Number.isNaN(from.getTime())) start = from;
    }
    if (dateTo) {
        const to = new Date(`${dateTo}T23:59:59.999`);
        if (!Number.isNaN(to.getTime())) end = to;
    }
    return { start, end };
}

/**
 * Filtra saídas pelo período da lista (vencimento da fatura no cartão).
 * Aceita dateFrom/dateTo sincronizados do drawer sem cair no filtro por data da compra.
 */
export function filterExpenseRowsForListPeriod(rows, accounts, periodStart, periodEnd, opts = {}) {
    const { start, end } = resolveExpenseListBounds(
        periodStart,
        periodEnd,
        opts.dateFrom,
        opts.dateTo
    );
    const byId = new Map((accounts || []).map((a) => [a.id, a]));
    return (rows || []).filter((m) => {
        // referenceOnly (pré-âncora) continua na lista de Saídas — como no legacy.
        // Dashboard/ledger oficiais é que ignoram; aqui o usuário precisa ver jan–mar e
        // parcelas de cartão cuja compra foi antes do âncora mas o vencimento cai no mês.
        const acc = m.accountId ? byId.get(m.accountId) : undefined;
        return expenseMatchesListPeriod(m, acc, start, end);
    });
}