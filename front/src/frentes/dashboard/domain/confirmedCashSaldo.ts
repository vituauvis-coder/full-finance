import { movementSkipsAccountCashOut } from '@motor/dinheiro/cofrinho-movement-ledger.js';
import { expenseSettledInCashAccount } from '../../../lib/expenseRowCashOut';
import type { FinanceData } from '../../../lib/types/finance';
import type { DayDetailItem } from '../types/cashHeatmap';
import { buildDayDetailItemsTyped } from './cashHeatmap';
import { ledgerListPeriod } from './ledgerExtratoEnrichment';
import {
    collectCardInvoiceCashOutPlans,
    ledgerInvoiceCardIdFromItemId
} from './ledgerInvoiceCashOut';
import {
    gainSettledInCashAccount,
    payrollLoanExpenseSettledWithEstorno
} from './payrollLoanCashSettlement';
import { acceptedOutgoingSplits } from './splitRequestsForBalance';

function flowForDayItem(item: DayDetailItem): 'in' | 'out' {
    if (item.kind === 'gain') return 'in';
    if (item.kind === 'rateio' && item.rateioDirection === 'incoming') return 'in';
    return 'out';
}

/** Só movimentos que já entraram/saíram do caixa (confirmados no extrato). */
export function isSettledCashMovement(
    item: DayDetailItem,
    data: FinanceData,
    year: number,
    monthIndex: number,
    day: number,
    now = new Date()
): boolean {
    if (item.ledgerCarryMonth) return false;
    if (item.cardInvoicePayment) return false;
    if (item.kind === 'invoice') {
        const cardId = ledgerInvoiceCardIdFromItemId(item.id);
        if (!cardId) return false;
        if (!(Number(item.amount) > 0)) return false;
        const state = collectCardInvoiceCashOutPlans(
            cardId,
            year,
            monthIndex,
            data.userExpenses ?? [],
            data.userAccounts ?? [],
            data.userProfile,
            now
        );
        return state.allSettled;
    }
    if (item.rateioPendente || item.estornoExpectativa) return false;
    if (item.cashOutConfirm) {
        if (item.kind === 'expense') {
            const raw = item.id.includes(':') ? item.id.split(':').slice(-1)[0] : item.id;
            const bare = raw.startsWith('exp-') ? raw.slice(4) : raw;
            const exp = (data.userExpenses ?? []).find((e) => String(e.id) === bare);
            if (exp && payrollLoanExpenseSettledWithEstorno(exp, data, year, monthIndex, day)) {
                return true;
            }
        }
        return false;
    }

    const accounts = data.userAccounts ?? [];
    const byId = new Map(accounts.map((a) => [String(a.id), a]));
    const listPeriod = ledgerListPeriod(year, monthIndex, day);
    const profile = data.userProfile;

    if (item.kind === 'expense') {
        if (item.paidFromCofrinho) return false;
        const raw = item.id.includes(':') ? item.id.split(':').slice(-1)[0] : item.id;
        const bare = raw.startsWith('exp-') ? raw.slice(4) : raw;
        const exp = (data.userExpenses ?? []).find((e) => String(e.id) === bare);
        if (!exp) return false;
        if (movementSkipsAccountCashOut(exp)) return false;
        const acc = exp.accountId ? byId.get(String(exp.accountId)) : undefined;
        if (expenseSettledInCashAccount(exp, acc, profile, listPeriod, now)) return true;
        return payrollLoanExpenseSettledWithEstorno(exp, data, year, monthIndex, day);
    }

    if (item.kind === 'gain') {
        const raw = item.id.includes(':') ? item.id.split(':').slice(-1)[0] : item.id;
        const id = raw.startsWith('gain-') ? raw.slice(5) : raw;
        const gain = (data.userGains ?? []).find((g) => String(g.id) === id);
        if (!gain) return false;
        return gainSettledInCashAccount(gain, data, year, monthIndex, day);
    }

    if (item.kind === 'rateio') {
        if (item.pending) return false;
        const status = (item.status ?? '').trim().toLowerCase();
        return status !== 'pendente';
    }

    return false;
}

export type ConfirmedCashFlowTotals = {
    income: number;
    totalOut: number;
    saldo: number;
};

/** Entradas e saídas confirmadas no mês civil até o dia (inclusive). */
export function confirmedNetFlowThroughCivilDay(
    data: FinanceData,
    year: number,
    monthIndex: number,
    throughDay: number,
    now = new Date()
): ConfirmedCashFlowTotals {
    const expenses = data.userExpenses ?? [];
    const gains = data.userGains ?? [];
    const accounts = data.userAccounts ?? [];
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const lastDay = Math.min(daysInMonth, Math.max(1, throughDay));

    let income = 0;
    let totalOut = 0;
    const splitRequests = acceptedOutgoingSplits(data.expenseSplitRequests);
    const dayOpts = {
        cashSaldo: true as const,
        splitRequests,
        userProfile: data.userProfile ?? null
    };

    for (let day = 1; day <= lastDay; day++) {
        const items = buildDayDetailItemsTyped(expenses, gains, accounts, year, monthIndex, day, dayOpts);
        for (const item of items) {
            if (!isSettledCashMovement(item, data, year, monthIndex, day, now)) continue;
            const amount = Math.abs(Number(item.amount) || 0);
            if (flowForDayItem(item) === 'in') income += amount;
            else totalOut += amount;
        }
    }

    return { income, totalOut, saldo: income - totalOut };
}