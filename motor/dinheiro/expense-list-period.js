import { isCreditCardType } from './account-type.js';
import {
    calendarDayKeyFromDate,
    isPeriodConfirmedForDebit,
    parseCashOutConfirmedPeriods,
    parseCashOutPaidOnByPeriod
} from './cash-out-periods.js';
import {
    getInstallmentDueDates,
    getInstallmentState,
    getLoanInstallmentDueDates,
    isCardFaturaLinkedSubscription,
    isInstallmentDuePaidForCashOut
} from './credit-installments.js';
import { isLoanExpense } from './loan-expense.js';
import { expenseHasRecurrenceGroup, expenseIsFormalMonthlySeries } from './expense-recurrence-siblings.js';
import { movementCivilDate, movementDateToJsDate } from './movement-date.js';

function monthOrdinal(d) {
    return d.getFullYear() * 12 + d.getMonth();
}

/**
 * Um lançamento que repete todo mês sem fim (lista + totais).
 * Só `recurringMonthly` (1 linha, sem série formal).
 * Fixa sem Recorrente não projeta — evita inflar totais.
 */
export function expenseIndefiniteMonthlyRepeat(expense, account = null) {
    if (!expense) return false;
    const n = Math.max(1, parseInt(String(expense.installmentCount ?? '1'), 10) || 1);
    if (n >= 2) return false;
    const gid = expense.recurrenceGroupId ?? expense.recurrence_group_id;
    if (gid != null && String(gid).trim() !== '') return false;
    return expense.recurringMonthly === true;
}

/** Cobrança mensal contínua: dia do mês repetido a partir da 1ª data. */
export function recurringMonthlyOccurrenceInPeriod(expense, periodStart, periodEnd, account = null) {
    if (!expenseIndefiniteMonthlyRepeat(expense, account)) return null;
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
export function expenseUsesCardChargeCivilMonth(expense, account = null) {
    return isCardFaturaLinkedSubscription(expense, account);
}

/** Assinatura 1x no cartão: entra na fatura do mês da cobrança, não do vencimento seguinte. */
function expenseCardSubscriptionListedByChargeMonth(expense, account) {
    return !!(account && isCreditCardType(account.type) && isCardFaturaLinkedSubscription(expense, account));
}

function cardInvoiceDueOnCivilMonth(account, year, monthIndex) {
    const { dueDay } = resolveCreditBillingDays(account);
    if (dueDay == null) return null;
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    const day = Math.min(Math.max(1, Number(dueDay)), lastDay);
    return new Date(year, monthIndex, day, 12, 0, 0, 0);
}

function cardSubscriptionChargeInCivilMonth(expense, account, year, monthIndex) {
    const start = new Date(year, monthIndex, 1, 0, 0, 0, 0);
    const end = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999);
    if (expenseIndefiniteMonthlyRepeat(expense, account)) {
        return recurringMonthlyOccurrenceInPeriod(expense, start, end, account);
    }
    const purchase = movementCivilDate(expense?.date);
    if (Number.isNaN(purchase.getTime())) return null;
    if (purchase.getFullYear() !== year || purchase.getMonth() !== monthIndex) return null;
    return purchase;
}

/** Cobrança depois do vencimento entra na fatura do mês seguinte. */
function cardSubscriptionInvoiceDueForOccurrence(expense, account, occ) {
    if (!occ || Number.isNaN(occ.getTime())) return null;
    const { dueDay } = resolveCreditBillingDays(account);
    if (dueDay == null) return null;
    let year = occ.getFullYear();
    let monthIndex = occ.getMonth();
    if (occ.getDate() > Number(dueDay)) {
        monthIndex += 1;
        if (monthIndex > 11) {
            monthIndex = 0;
            year += 1;
        }
    }
    return cardInvoiceDueOnCivilMonth(account, year, monthIndex);
}

/**
 * Cobrança da assinatura que entra na fatura do período.
 * Dia 7 com vencimento 7 fica no mês; dia 22 vai para a fatura seguinte.
 */
export function cardSubscriptionOccurrenceBilledInPeriod(expense, account, periodStart, periodEnd) {
    if (!expenseCardSubscriptionListedByChargeMonth(expense, account)) return null;
    const start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
    const { dueDay } = resolveCreditBillingDays(account);
    if (dueDay == null) {
        const occ = recurringMonthlyOccurrenceInPeriod(expense, start, end, account);
        if (occ) return occ;
        const purchase = movementCivilDate(expense?.date);
        if (!Number.isNaN(purchase.getTime()) && purchase >= start && purchase <= end) return purchase;
        return null;
    }
    const purchase = movementCivilDate(expense?.date);
    // A cobrança do mês anterior, depois do vencimento, entra nesta fatura.
    const startOrd = monthOrdinal(start) - 1;
    const endOrd = monthOrdinal(end);
    const baseOrd = Number.isNaN(purchase.getTime()) ? startOrd : monthOrdinal(purchase);
    for (let ord = Math.max(startOrd, baseOrd); ord <= endOrd; ord += 1) {
        const year = Math.floor(ord / 12);
        const monthIndex = ord % 12;
        const occ = cardSubscriptionChargeInCivilMonth(expense, account, year, monthIndex);
        if (!occ) continue;
        const due = cardSubscriptionInvoiceDueForOccurrence(expense, account, occ);
        if (due && due >= start && due <= end) return occ;
    }
    return null;
}

/**
 * Assinatura listada no mês da cobrança: o status pago segue o vencimento da fatura
 * daquele mês, mesmo quando o ciclo do cartão empurra a cobrança para o mês seguinte.
 */
export function expenseCardSubscriptionInvoiceDueInListPeriod(expense, account, periodStart, periodEnd) {
    if (!expenseCardSubscriptionListedByChargeMonth(expense, account)) return null;
    const start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
    if (!expenseMatchesListPeriod(expense, account, start, end)) return null;
    const occ = cardSubscriptionOccurrenceBilledInPeriod(expense, account, start, end);
    if (occ) return cardSubscriptionInvoiceDueForOccurrence(expense, account, occ);
    return cardInvoiceDueOnCivilMonth(account, start.getFullYear(), start.getMonth());
}

export function creditInstallmentDueDatesForList(expense, account) {
    if (!account || !isCreditCardType(account.type)) return [];
    if (expenseUsesCardChargeCivilMonth(expense, account)) return [];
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
    const recurringOcc = recurringMonthlyOccurrenceInPeriod(expense, periodStart, periodEnd, account);
    if (recurringOcc) return recurringOcc;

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
        const due = expenseListDisplayDueDate(expense, account, periodStart, periodEnd);
        if (due) return due;
        const purchase = movementCivilDate(expense?.date);
        if (!Number.isNaN(purchase.getTime())) return purchase;
        const raw = movementDateToJsDate(expense?.date);
        return Number.isNaN(raw.getTime()) ? null : raw;
    }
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
    if (
        expenseHasRecurrenceGroup(expense) &&
        (!account || !isCreditCardType(account.type)) &&
        !isLoanExpense(expense)
    ) {
        const purchase = movementCivilDate(expense?.date);
        if (Number.isNaN(purchase.getTime()) || purchase < start || purchase > end) return null;
        return purchase;
    }
    if (expenseCardSubscriptionListedByChargeMonth(expense, account)) {
        const occ = cardSubscriptionOccurrenceBilledInPeriod(expense, account, start, end);
        if (!occ) return null;
        const { closeDay, dueDay } = resolveCreditBillingDays(account);
        if (dueDay != null) {
            const dues = getInstallmentDueDates(occ, 1, closeDay, dueDay);
            if (dues[0] && !Number.isNaN(dues[0].getTime())) return dues[0];
        }
        return occ;
    }
    const dueDates = creditInstallmentDueDatesForList(expense, account);
    for (const d of dueDates) {
        if (d >= start && d <= end) return d;
    }

    const n = Math.max(1, parseInt(String(expense?.installmentCount ?? '1'), 10) || 1);
    if (
        n >= 2 &&
        account &&
        !isCreditCardType(account.type) &&
        (!expenseHasRecurrenceGroup(expense) || isLoanExpense(expense))
    ) {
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

function startOfDayAnchor(d) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
}

/**
 * Vencimento de referência no recorte da lista: primeira parcela em aberto no intervalo;
 * se todas pagas no intervalo, a última (rótulo / desfazer confirmação).
 */
export function expenseAnchorDueInListPeriod(
    expense,
    account,
    periodStart,
    periodEnd,
    userProfile = null,
    now = new Date()
) {
    const start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;

    const st = getInstallmentState(expense, account, now, userProfile);
    if (st.applies && st.dueDates?.length) {
        const t0 = startOfDayAnchor(start).getTime();
        const t1 = end.getTime();
        const inPeriod = st.dueDates.filter((d) => {
            const u = startOfDayAnchor(d).getTime();
            return u >= t0 && u <= t1;
        });
        if (inPeriod.length) {
            for (const d of inPeriod) {
                if (!isInstallmentDuePaidForCashOut(expense, account, d, userProfile, now)) return d;
            }
            return inPeriod[inPeriod.length - 1];
        }
    }

    return expenseListDisplayDueDate(expense, account, start, end);
}

function periodIsSingleCivilMonth(start, end) {
    return start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth();
}

/**
 * A fatura daquele mês já foi paga: alguma linha registrou o dia do pagamento.
 * Confirmar uma compra isolada não quita o restante da fatura.
 */
export function cardInvoiceMonthHasPaymentEvidence(account, expenses, periodStart, periodEnd) {
    if (!account || !isCreditCardType(account.type)) return false;
    const start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
    if (!periodIsSingleCivilMonth(start, end)) return false;
    const due = cardInvoiceDueOnCivilMonth(account, start.getFullYear(), start.getMonth());
    if (!due) return false;
    const dueKey = calendarDayKeyFromDate(due);
    for (const exp of expenses || []) {
        if (String(exp?.accountId ?? '') !== String(account.id)) continue;
        if (!expenseMatchesListPeriod(exp, account, start, end)) continue;
        const paidOn = parseCashOutPaidOnByPeriod(exp);
        if (paidOn.has(dueKey)) return true;
    }
    return false;
}

function civilDayFromKey(key) {
    if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(String(key))) return null;
    const d = new Date(`${key}T12:00:00`);
    return Number.isNaN(d.getTime()) ? null : d;
}

/** Dia em que a fatura do mês foi paga, ou o próprio vencimento se só houver confirmação. */
export function cardInvoiceMonthPaymentDate(account, expenses, periodStart, periodEnd) {
    if (!cardInvoiceMonthHasPaymentEvidence(account, expenses, periodStart, periodEnd)) return null;
    const start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    const due = cardInvoiceDueOnCivilMonth(account, start.getFullYear(), start.getMonth());
    if (!due) return null;
    const dueKey = calendarDayKeyFromDate(due);
    let earliest = null;
    for (const exp of expenses || []) {
        if (String(exp?.accountId ?? '') !== String(account.id)) continue;
        if (!expenseMatchesListPeriod(exp, account, start, end)) continue;
        const paidOn = parseCashOutPaidOnByPeriod(exp);
        const paid = civilDayFromKey(paidOn.get(dueKey));
        if (!paid) continue;
        if (!earliest || paid < earliest) earliest = paid;
    }
    return earliest || due;
}

function invoiceLineChargeDateInPeriod(expense, account, start, end) {
    const billed = cardSubscriptionOccurrenceBilledInPeriod(expense, account, start, end);
    if (billed) return billed;
    const purchase = movementCivilDate(expense?.date);
    return Number.isNaN(purchase.getTime()) ? null : purchase;
}

function cardInvoiceLineChargedAfterPayment(expense, account, expenses, start, end) {
    const paidOn = cardInvoiceMonthPaymentDate(account, expenses, start, end);
    const charged = invoiceLineChargeDateInPeriod(expense, account, start, end);
    if (!paidOn || !charged) return false;
    const paidDay = new Date(paidOn.getFullYear(), paidOn.getMonth(), paidOn.getDate()).getTime();
    const chargeDay = new Date(charged.getFullYear(), charged.getMonth(), charged.getDate()).getTime();
    return chargeDay > paidDay;
}

/**
 * Linha da fatura do mês listado já foi paga.
 * O débito no caixa continua no vencimento do ciclo. O status também aceita a
 * confirmação do mês da fatura, quando a cobrança cai depois do fechamento.
 * Se a fatura do mês já foi paga, todas as linhas dela entram como pagas.
 */
export function isCardInvoiceLinePaidInListPeriod(
    expense,
    account,
    periodStart,
    periodEnd,
    userProfile = null,
    now = new Date(),
    siblingExpenses = null
) {
    if (!expense || !account || !isCreditCardType(account.type)) return false;
    const start = periodStart instanceof Date ? periodStart : new Date(periodStart);
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;

    const due = expenseAnchorDueInListPeriod(expense, account, start, end, userProfile, now);
    if (due && isInstallmentDuePaidForCashOut(expense, account, due, userProfile, now)) return true;

    if (
        siblingExpenses &&
        expenseMatchesListPeriod(expense, account, start, end) &&
        cardInvoiceMonthHasPaymentEvidence(account, siblingExpenses, start, end) &&
        !cardInvoiceLineChargedAfterPayment(expense, account, siblingExpenses, start, end)
    ) {
        return true;
    }

    if (!expenseCardSubscriptionListedByChargeMonth(expense, account)) return false;
    if (!expenseMatchesListPeriod(expense, account, start, end)) return false;

    const confirmed = parseCashOutConfirmedPeriods(expense);
    const invoiceDue = expenseCardSubscriptionInvoiceDueInListPeriod(expense, account, start, end);
    if (invoiceDue && isPeriodConfirmedForDebit(confirmed, invoiceDue)) return true;

    const occ = cardSubscriptionOccurrenceBilledInPeriod(expense, account, start, end);
    return !!(occ && isPeriodConfirmedForDebit(confirmed, occ));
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
            return cardSubscriptionOccurrenceBilledInPeriod(expense, account, start, end) != null;
        }
        const dueDates = creditInstallmentDueDatesForList(expense, account);
        if (dueDates.length > 0) {
            return dueDates.some((d) => d >= start && d <= end);
        }
        return purchase >= start && purchase <= end;
    }

    if (isLoanExpense(expense) && (!account || !isCreditCardType(account.type)) && n >= 2) {
        const dueDates = getLoanInstallmentDueDates(purchase, n);
        if (dueDates.some((d) => d >= start && d <= end)) return true;
    }

    /** Série mensal (não empréstimo): só o mês civil da linha — nunca cronograma de parcelas contíguas. */
    if (
        expenseHasRecurrenceGroup(expense) &&
        (!account || !isCreditCardType(account.type)) &&
        !isLoanExpense(expense)
    ) {
        return purchase >= start && purchase <= end;
    }

    if (n >= 2 && (!account || !isCreditCardType(account.type))) {
        const dueDates = getLoanInstallmentDueDates(purchase, n);
        if (dueDates.some((d) => d >= start && d <= end)) return true;
    }

    if (expenseIndefiniteMonthlyRepeat(expense, account) && (!account || !isCreditCardType(account.type))) {
        return recurringMonthlyOccurrenceInPeriod(expense, start, end, account) != null;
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

/** Séries de assinatura no cartão, por recurrenceGroupId. A projeção usa a última cobrança até o mês. */
function cardSubscriptionSeriesByGroup(rows, byId) {
    const byGid = new Map();
    for (const m of rows || []) {
        const acc = m.accountId ? byId.get(m.accountId) : undefined;
        if (!acc || !isCreditCardType(acc.type)) continue;
        if (!isCardFaturaLinkedSubscription(m, acc)) continue;
        if (expenseIndefiniteMonthlyRepeat(m, acc)) continue;
        const gid = String(m.recurrenceGroupId ?? m.recurrence_group_id ?? '').trim();
        if (!gid) continue;
        const n = Math.max(1, parseInt(String(m.installmentCount ?? '1'), 10) || 1);
        if (n >= 2) continue;
        const d = movementCivilDate(m.date);
        if (Number.isNaN(d.getTime())) continue;
        const list = byGid.get(gid);
        if (list) list.push(m);
        else byGid.set(gid, [m]);
    }
    return byGid;
}

/** Última cobrança da série com data até o fim do período — é o cartão que segue nos meses seguintes. */
function latestCardSubscriptionOnOrBefore(series, periodEnd) {
    const end = periodEnd instanceof Date ? periodEnd : new Date(periodEnd);
    if (Number.isNaN(end.getTime())) return null;
    let best = null;
    let bestT = -Infinity;
    for (const m of series || []) {
        const d = movementCivilDate(m.date);
        if (Number.isNaN(d.getTime()) || d.getTime() > end.getTime()) continue;
        if (d.getTime() >= bestT) {
            bestT = d.getTime();
            best = m;
        }
    }
    return best;
}

/** Trata série «1 linha por mês» no cartão como assinatura contínua na lista. */
export function cardSubscriptionSeriesAsRecurringTemplate(expense, anchorDate) {
    if (!expense || !anchorDate || Number.isNaN(anchorDate.getTime())) return null;
    return {
        ...expense,
        date: calendarDayKeyFromDate(anchorDate),
        recurringMonthly: true,
        recurrenceGroupId: null,
        recurrence_group_id: null
    };
}

/**
 * Filtra saídas pelo período da lista (vencimento da fatura no cartão).
 * Aceita dateFrom/dateTo sincronizados do drawer sem cair no filtro por data da compra.
 */
function normalizeDescKey(expense) {
    return String(expense?.description ?? '')
        .trim()
        .toLowerCase();
}

/** Contrato N× (valor total) quando já há série `recurrence_group_id` mês a mês — não listar de novo. */
export function expenseHideShadowContractAmongSeriesPeers(expense, allRows) {
    const n = Math.max(1, parseInt(String(expense?.installmentCount ?? '1'), 10) || 1);
    if (n < 2) return false;
    if (expenseHasRecurrenceGroup(expense)) return false;
    const key = normalizeDescKey(expense);
    if (!key) return false;
    const acc = String(expense?.accountId ?? expense?.account_id ?? '');
    let seriePeers = 0;
    for (const r of allRows || []) {
        if (!r || String(r.id) === String(expense.id)) continue;
        if (normalizeDescKey(r) !== key) continue;
        if (acc && String(r.accountId ?? r.account_id ?? '') !== acc) continue;
        if (!expenseHasRecurrenceGroup(r)) continue;
        if (expenseInstallmentCountOne(r) >= 2) continue;
        seriePeers += 1;
    }
    return seriePeers >= 2;
}

function expenseInstallmentCountOne(expense) {
    return Math.max(1, parseInt(String(expense?.installmentCount ?? expense?.installment_count ?? '1'), 10) || 1);
}

export function filterExpenseRowsForListPeriod(rows, accounts, periodStart, periodEnd, opts = {}) {
    const { start, end } = resolveExpenseListBounds(
        periodStart,
        periodEnd,
        opts.dateFrom,
        opts.dateTo
    );
    const byId = new Map((accounts || []).map((a) => [a.id, a]));
    const seriesByGid = cardSubscriptionSeriesByGroup(rows, byId);
    const coveredGid = new Set();
    const out = [];

    for (const m of rows || []) {
        if (expenseHideShadowContractAmongSeriesPeers(m, rows)) continue;
        const acc = m.accountId ? byId.get(m.accountId) : undefined;
        if (!expenseMatchesListPeriod(m, acc, start, end)) continue;
        out.push(m);
        const gid = String(m.recurrenceGroupId ?? m.recurrence_group_id ?? '').trim();
        if (gid && seriesByGid.has(gid)) coveredGid.add(gid);
    }

    for (const [gid, series] of seriesByGid) {
        if (coveredGid.has(gid)) continue;
        const template = latestCardSubscriptionOnOrBefore(series, end);
        if (!template) continue;
        const anchor = movementCivilDate(template.date);
        const acc = template.accountId ? byId.get(template.accountId) : undefined;
        const virtual = cardSubscriptionSeriesAsRecurringTemplate(template, anchor);
        if (!virtual || !expenseMatchesListPeriod(virtual, acc, start, end)) continue;
        const occurrence =
            cardSubscriptionOccurrenceBilledInPeriod(virtual, acc, start, end) ||
            recurringMonthlyOccurrenceInPeriod(virtual, start, end, acc);
        if (occurrence) {
            virtual.seriesAccountFrom = calendarDayKeyFromDate(occurrence);
            virtual.seriesSourceId = String(template.id);
            virtual.seriesRecurrenceGroupId = gid;
        }
        out.push(virtual);
    }
    return out;
}