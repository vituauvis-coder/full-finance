import { isCreditCardType } from './account-type.js';
import { getExpensePerInstallmentDisplayAmount } from './credit-installments.js';
import { listCardCashOutExtratoLinesForCivilDay } from './card-cash-out-extrato.js';
import { listCardInvoiceBucketsForCivilMonth } from './card-invoice-ledger.js';
import { movementSkipsAccountCashOut } from './cofrinho-movement-ledger.js';
import { expenseLedgerDisplayDate, filterExpenseRowsForListPeriod } from './expense-list-period.js';
import { applySplitNetToContribution } from './split-net.js';
import { movementCivilDate } from './movement-date.js';

function movementDate(movement) {
    return movementCivilDate(movement?.date);
}

function sameCalendarDay(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function assignOutLevel(dayMap) {
    let max = 0;
    for (const agg of dayMap.values()) {
        if (agg.totalSaida > agg.totalEntrada && agg.totalSaida > max) max = agg.totalSaida;
    }
    for (const agg of dayMap.values()) {
        if (agg.totalSaida <= agg.totalEntrada || agg.totalSaida <= 0 || max <= 0) {
            agg.nivelSaida = 0;
        } else {
            const ratio = agg.totalSaida / max;
            agg.nivelSaida = ratio > 0.66 ? 3 : ratio > 0.33 ? 2 : 1;
        }
    }
}

export function sumCardExpensesInMonth(cardId, expenses, year, monthIndex, accounts = []) {
    const start = new Date(year, monthIndex, 1);
    const end = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999);
    const accountById = new Map((accounts || []).map((a) => [String(a.id), a]));
    const id = String(cardId);
    const inPeriod = filterExpenseRowsForListPeriod(expenses, accounts, start, end);
    let sum = 0;
    for (const t of inPeriod) {
        if (String(t.accountId) !== id) continue;
        const acc = accountById.get(id);
        if (!acc || !isCreditCardType(acc.type)) continue;
        const amt = getExpensePerInstallmentDisplayAmount(t, acc) || Number(t.amount) || 0;
        if (amt > 0) sum += amt;
    }
    return sum;
}

/** Totais de fatura por dia de vencimento (mês da fatura, igual à lista de Saídas). */
export function buildInvoicesByDueDay(accounts, expenses, year, monthIndex, opts = {}) {
    const map = new Map();
    const buckets = listCardInvoiceBucketsForCivilMonth(accounts, expenses, year, monthIndex, opts);
    for (const b of buckets) {
        const day = b.dueDate.getDate();
        if (!map.has(day)) map.set(day, []);
        map.get(day).push({
            cardId: b.cardId,
            cardName: b.cardName,
            amount: b.amount,
            dueKey: b.dueKey
        });
    }
    return map;
}

export function buildMonthDayMap(expenses, gains, accounts, year, monthIndex) {
    const dayMap = new Map();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
        dayMap.set(d, { totalSaida: 0, totalEntrada: 0, temFatura: false, nivelSaida: 0, faturas: [] });
    }

    const invoicesByDay = buildInvoicesByDueDay(accounts, expenses, year, monthIndex);
    invoicesByDay.forEach((list, d) => {
        const agg = dayMap.get(d);
        if (agg && list.length > 0) {
            agg.temFatura = true;
            agg.faturas = list;
        }
    });

    for (const t of expenses || []) {
        if (movementSkipsAccountCashOut(t)) continue;
        const d = movementDate(t);
        if (d.getFullYear() !== year || d.getMonth() !== monthIndex) continue;
        const agg = dayMap.get(d.getDate());
        if (agg) agg.totalSaida += Number(t.amount) || 0;
    }
    for (const t of gains || []) {
        const d = movementDate(t);
        if (d.getFullYear() !== year || d.getMonth() !== monthIndex) continue;
        const agg = dayMap.get(d.getDate());
        if (agg) agg.totalEntrada += Number(t.amount) || 0;
    }

    assignOutLevel(dayMap);
    return dayMap;
}

/** Agregação por mês civil (12 células) — visão «ano inteiro» da Carteira. */
export function buildYearMonthMap(expenses, gains, accounts, year) {
    const monthMap = new Map();
    for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
        const dayMap = buildMonthDayMap(expenses, gains, accounts, year, monthIndex);
        let totalSaida = 0;
        let totalEntrada = 0;
        let temFatura = false;
        const faturas = [];
        for (const agg of dayMap.values()) {
            totalSaida += agg.totalSaida;
            totalEntrada += agg.totalEntrada;
            if (agg.temFatura) {
                temFatura = true;
                faturas.push(...(agg.faturas || []));
            }
        }
        monthMap.set(monthIndex, {
            totalSaida,
            totalEntrada,
            temFatura,
            nivelSaida: 0,
            faturas
        });
    }
    assignOutLevel(monthMap);
    return monthMap;
}

function expenseStatusLabel(t) {
    if (t.isPaid === true) return 'Pago';
    if (t.isPaid === false) return 'Pendente';
    return 'Saída';
}

function buildMonthDetailContext(expenses, gains, accounts, year, monthIndex, opts = {}) {
    const periodStart = new Date(year, monthIndex, 1);
    const periodEnd = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999);
    const accountById = new Map((accounts || []).map((a) => [String(a.id), a]));
    const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    return {
        periodStart,
        periodEnd,
        inPeriod: filterExpenseRowsForListPeriod(expenses, accounts, periodStart, periodEnd),
        invoicesByDay: buildInvoicesByDueDay(accounts, expenses, year, monthIndex, opts),
        accountById,
        monthKey
    };
}

function buildDayDetailItemsCore(ctx, accounts, expenses, gains, year, monthIndex, day, opts = {}) {
    const target = new Date(year, monthIndex, day);
    const items = [];

    for (const inv of ctx.invoicesByDay.get(day) || []) {
        const invId = inv.dueKey ? `inv-${inv.cardId}--${inv.dueKey}` : `inv-${inv.cardId}`;
        items.push({
            id: invId,
            kind: 'invoice',
            title: `Fatura — ${inv.cardName}`,
            amount: inv.amount,
            bank: inv.cardName,
            tag: '',
            status: 'Vencimento',
            pending: false
        });
    }

    const cardPayOpts = {
        now: opts.now,
        userProfile: opts.userProfile,
        splitRequests: opts.splitRequests,
        allExpenses: opts.allExpenses ?? expenses
    };
    /** Débito no saldo no dia do pagamento; no extrato só a fatura no vencimento (com ✓). */
    const includeCardInvoicePaymentLines = Boolean(opts.cashSaldo) && !opts.extrato;
    if (includeCardInvoicePaymentLines) {
        try {
            items.push(
                ...listCardCashOutExtratoLinesForCivilDay(
                    accounts,
                    expenses,
                    year,
                    monthIndex,
                    day,
                    cardPayOpts
                )
            );
        } catch (err) {
            console.error('listCardCashOutExtratoLinesForCivilDay', year, monthIndex, day, err);
        }
    }

    for (const t of ctx.inPeriod) {
        const paidFromCofrinho = movementSkipsAccountCashOut(t);
        if (paidFromCofrinho && !opts.includeCofrinhoOutflows) continue;
        const acc = ctx.accountById.get(String(t.accountId));
        if (acc && isCreditCardType(acc.type)) continue;
        const ledgerDate = expenseLedgerDisplayDate(t, acc, ctx.periodStart, ctx.periodEnd);
        if (!ledgerDate || !sameCalendarDay(ledgerDate, target)) continue;
        let displayAmt = getExpensePerInstallmentDisplayAmount(t, acc) || Number(t.amount) || 0;
        if (opts.splitRequests?.length) {
            displayAmt = applySplitNetToContribution(
                t,
                ctx.monthKey,
                displayAmt,
                opts.splitRequests,
                opts.allExpenses ?? expenses
            );
        }
        if (displayAmt <= 0) continue;
        const tagParts = [t.category || t.subcategory || ''].filter(Boolean);
        if (paidFromCofrinho) tagParts.push('Cofrinho · viagem');
        items.push({
            id: `exp-${t.id}`,
            kind: 'expense',
            title: t.description || 'Saída',
            amount: displayAmt,
            bank: acc?.name || '—',
            tag: tagParts.filter(Boolean).join(' · '),
            status: expenseStatusLabel(t),
            pending: t.isPaid === false,
            paidFromCofrinho: paidFromCofrinho ? true : undefined
        });
    }
    for (const t of gains || []) {
        const d = movementDate(t);
        if (!sameCalendarDay(d, target)) continue;
        const acc = ctx.accountById.get(String(t.accountId));
        items.push({
            id: `gain-${t.id}`,
            kind: 'gain',
            title: t.description || 'Entrada',
            amount: Number(t.amount) || 0,
            bank: acc?.name || '—',
            tag: t.category || '',
            status: t.isPaid === false ? 'Pendente' : 'Recebido',
            pending: t.isPaid === false
        });
    }

    items.sort((a, b) => b.amount - a.amount);
    return items;
}

function invoiceLedgerOpts(opts = {}) {
    return {
        splitRequests: opts.splitRequests,
        allExpenses: opts.allExpenses,
        userProfile: opts.userProfile,
        now: opts.now
    };
}

export function buildDayDetailItems(expenses, gains, accounts, year, monthIndex, day, opts = {}) {
    const ctx = buildMonthDetailContext(
        expenses,
        gains,
        accounts,
        year,
        monthIndex,
        invoiceLedgerOpts(opts)
    );
    return buildDayDetailItemsCore(ctx, accounts, expenses, gains, year, monthIndex, day, opts);
}

/**
 * Um único filtro de saídas no mês — extrato/mapa não repetem `filterExpenseRowsForListPeriod` por dia.
 * @returns {Map<number, object[]>}
 */
export function buildMonthDayDetailItemsMap(
    expenses,
    gains,
    accounts,
    year,
    monthIndex,
    opts = {},
    dayNumbers = null
) {
    const ctx = buildMonthDetailContext(
        expenses,
        gains,
        accounts,
        year,
        monthIndex,
        invoiceLedgerOpts(opts)
    );
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const days =
        Array.isArray(dayNumbers) && dayNumbers.length > 0
            ? dayNumbers
            : Array.from({ length: daysInMonth }, (_, i) => i + 1);
    const out = new Map();
    for (const day of days) {
        if (!Number.isFinite(day) || day < 1 || day > daysInMonth) continue;
        out.set(day, buildDayDetailItemsCore(ctx, accounts, expenses, gains, year, monthIndex, day, opts));
    }
    return out;
}