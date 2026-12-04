import { movementSkipsAccountCashOut } from '@motor/dinheiro/cofrinho-movement-ledger.js';
import { isSplitReimbursementGain } from '@motor/dinheiro/split-net.js';
import { expenseSettledInCashAccount } from '../../../lib/expenseRowCashOut';
import { movementDate } from '../../../lib/period';
import type { FinanceData, Movement } from '../../../lib/types/finance';
import { isGainEstornoRow, isPayrollLoanEstornoGain } from '../../dinheiro/domain/gainEstorno';
import { gainCountsAsIncome } from '../../dinheiro/domain/gainIncome';
import type { DayDetailItem } from '../types/cashHeatmap';
import { buildDayDetailItemsTyped } from './cashHeatmap';
import { ledgerListPeriod } from './ledgerExtratoEnrichment';
import { acceptedOutgoingSplits } from './splitRequestsForBalance';

/** Estorno no mesmo holerite (ex.: empréstimo) — conta no caixa se o salário do dia já está recebido. */
function gainSettledInCashAccount(
    gain: Movement,
    data: FinanceData,
    year: number,
    monthIndex: number,
    day: number
): boolean {
    if (isGainEstornoRow(gain)) return gain.isPaid !== false;
    if (gain.isPaid === true) return true;
    if (gain.isPaid === false) {
        if (isPayrollLoanEstornoGain(gain)) {
            return (data.userGains ?? []).some((g) => {
                if (String(g.id) === String(gain.id)) return false;
                if (isPayrollLoanEstornoGain(g)) return false;
                if (!gainCountsAsIncome(g)) return false;
                if (g.isPaid === false) return false;
                if (String(g.accountId ?? '') !== String(gain.accountId ?? '')) return false;
                const gd = movementDate(g);
                return gd.getFullYear() === year && gd.getMonth() === monthIndex && gd.getDate() === day;
            });
        }
        return false;
    }
    if (isSplitReimbursementGain(gain)) return false;
    return gainCountsAsIncome(gain);
}

/** Saída espelho do empréstimo no holerite — liquida junto com o estorno no mesmo dia/conta. */
function payrollLoanExpenseSettledWithEstorno(
    expense: Movement,
    data: FinanceData,
    year: number,
    monthIndex: number,
    day: number,
    now = new Date()
): boolean {
    const desc = String(expense.description ?? '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '');
    if (!/emprestimo/.test(desc) || desc.startsWith('estorno')) return false;
    const accountId = expense.accountId != null ? String(expense.accountId) : '';
    if (!accountId) return false;
    return (data.userGains ?? []).some((g) => {
        if (!isPayrollLoanEstornoGain(g)) return false;
        if (String(g.accountId ?? '') !== accountId) return false;
        const gd = movementDate(g);
        if (gd.getFullYear() !== year || gd.getMonth() !== monthIndex || gd.getDate() !== day) return false;
        return gainSettledInCashAccount(g, data, year, monthIndex, day, now);
    });
}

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
    if (item.kind === 'invoice') return false;
    if (item.rateioPendente || item.estornoExpectativa) return false;
    if (item.cashOutConfirm) return false;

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
        return payrollLoanExpenseSettledWithEstorno(exp, data, year, monthIndex, day, now);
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
    const dayOpts = { cashSaldo: true as const, splitRequests };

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