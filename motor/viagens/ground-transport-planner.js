/**
 * Contas da interface do planejador terrestre.
 * Não altera spent(), expensesSpent() nem o comprometido do Orçamento.
 */

import { groundTransportsFromPayload } from './ground-transport.js';

function money(n) {
    const v = Number(n);
    return Number.isFinite(v) ? Math.max(0, v) : 0;
}

function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
}

export function groundTransportScope(item) {
    const scope = String(item?.scope ?? item?.plannerScope ?? '').trim();
    if (scope === 'intercity' || scope === 'local') return scope;
    return null;
}

export function groundTransportExpenseId(item) {
    const id = item?.expenseId ?? item?.expense_id ?? null;
    const text = String(id ?? '').trim();
    return text || null;
}

export function categoryTransportExpenses(payload = {}) {
    return (payload.expenses ?? []).filter((expense) => {
        if (expense?.customCategoryId || expense?.custom_category_id) return false;
        return expense?.category === 'transporte';
    });
}

export function toBrl(amount, currency, fxRate) {
    const value = money(amount);
    const code = String(currency ?? 'BRL').trim().toUpperCase() || 'BRL';
    if (code === 'BRL') return round2(value);
    const fx = Number(fxRate);
    if (!Number.isFinite(fx) || fx <= 0) return 0;
    return round2(value * fx);
}

export function groupTotal(amount, amountMode, passengers) {
    const value = money(amount);
    if (amountMode === 'individual') return round2(value * Math.max(1, Number(passengers) || 1));
    return round2(value);
}

export function estimatedAmountOf(item) {
    if (item?.estimatedAmount != null || item?.estimated_amount != null) {
        return money(item.estimatedAmount ?? item.estimated_amount);
    }
    return money(item?.amount);
}

export function estimatedCurrencyOf(item) {
    if (item?.estimatedAmount != null || item?.estimated_amount != null || item?.currency) {
        return String(item.currency ?? 'BRL').toUpperCase();
    }
    return 'BRL';
}

export function estimatedFxOf(item) {
    if (estimatedCurrencyOf(item) === 'BRL') return 1;
    const fx = Number(item?.fxRate ?? item?.fx_rate);
    return Number.isFinite(fx) && fx > 0 ? fx : 0;
}

export function estimatedBrl(item) {
    const currency = estimatedCurrencyOf(item);
    const grouped = groupTotal(
        estimatedAmountOf(item),
        item?.amountMode ?? item?.amount_mode ?? 'total',
        item?.passengers
    );
    if (item?.estimatedAmount == null && item?.estimated_amount == null) {
        return round2(money(item?.amount));
    }
    return toBrl(grouped, currency, estimatedFxOf(item));
}

export function contractedBrl(item) {
    const amount = item?.contractedAmount ?? item?.contracted_amount;
    if (amount == null || amount === '') return 0;
    const currency = String(item?.contractedCurrency ?? item?.contracted_currency ?? item?.currency ?? 'BRL').toUpperCase();
    const fx = currency === 'BRL' ? 1 : Number(item?.contractedFxRate ?? item?.contracted_fx_rate ?? item?.fxRate ?? item?.fx_rate);
    const grouped = groupTotal(amount, item?.contractedAmountMode ?? item?.amountMode ?? item?.amount_mode ?? 'total', item?.passengers);
    return toBrl(grouped, currency, fx);
}

export function uncoveredItemBrl(item) {
    const contracted = contractedBrl(item);
    if (contracted > 0) return contracted;
    return estimatedBrl(item);
}

function paidAmountForExpense(expense, financeLines = []) {
    const line = financeLines.find((row) => (row.tripExpenseId ?? row.trip_expense_id) === expense.id);
    if (line?.isPaid === true) return money(expense.amount);
    return 0;
}

/**
 * @param {{ payload?: object, budgetCaps?: Record<string, number>, financeMovements?: object[] }} input
 */
export function groundTransportPlannerSnapshot({ payload = {}, budgetCaps = {}, financeMovements = [] } = {}) {
    const cap = money(budgetCaps?.transporte);
    const expenses = categoryTransportExpenses(payload);
    const expenseById = new Map(expenses.map((expense) => [String(expense.id), expense]));
    const committed = round2(expenses.reduce((sum, expense) => sum + money(expense.amount), 0));
    const paid = round2(expenses.reduce((sum, expense) => sum + paidAmountForExpense(expense, financeMovements), 0));

    const items = groundTransportsFromPayload(payload);
    let estimated = 0;
    let contracted = 0;
    let uncovered = 0;
    const linkedExpenseIds = new Set();

    for (const item of items) {
        estimated += estimatedBrl(item);
        contracted += contractedBrl(item);
        const expenseId = groundTransportExpenseId(item);
        if (expenseId && expenseById.has(expenseId)) {
            linkedExpenseIds.add(expenseId);
            continue;
        }
        uncovered += uncoveredItemBrl(item);
    }

    estimated = round2(estimated);
    contracted = round2(contracted);
    uncovered = round2(uncovered);
    const projected = round2(committed + uncovered);
    const margin = round2(cap - projected);

    return {
        cap,
        estimated,
        contracted,
        committed,
        paid,
        uncovered,
        projected,
        margin,
        linkedExpenseIds: [...linkedExpenseIds],
        expenseCount: expenses.length,
        itemCount: items.length
    };
}
