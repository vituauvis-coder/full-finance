import { getCreditCardCumulativeCashOutThrough } from '@motor/dinheiro/credit-installments.js';
import { isSplitReimbursementGain } from '@motor/dinheiro/split-net.js';
import {
    sumAcceptedSettledFullSplitForRelatedExpense,
    sumAcceptedSettledInstallmentSplitThroughMonth,
    movementMonthKey
} from '@legacy/js/core/split-net.js';
import { pickPrimaryCashAccounts } from '@motor/dinheiro/primary-cash-balance.js';
import { cashBalanceAccountForDisplay } from '@motor/dinheiro/wallet-institution-functions.js';
import { isCreditCardType, isCashBalanceAccountType } from '../../../lib/accounts';
import { getPeriodDateBounds, movementDate, isCivilYearPeriod, MONTH_NAMES, monthIndexFromPeriod } from '../../../lib/period';
import type { Account, FinanceData, Movement, SplitBundle } from '../../../lib/types/finance';
import { movementSkipsAccountCashOut } from '../../dinheiro/domain/cofrinhoMovementLedger';
import { acceptedOutgoingSplits } from './splitRequestsForBalance';
import { scopeAccountsToViewer } from './dashboardBalanceAccountTag';

export type CashBalanceLedgerEvent = {
    id: string;
    flow: 'in' | 'out';
    movementId: string;
    sortAt: number;
    title: string;
    amount: number;
    accountId: string;
    viaAccountId?: string;
};

/** @deprecated use CashBalanceLedgerEvent */
export type CashBalanceOutflowEvent = CashBalanceLedgerEvent & { expenseId: string };

function movementTitle(m: Movement, fallback: string): string {
    const parts = [m.description, m.category, m.subcategory].map((x) => String(x ?? '').trim()).filter(Boolean);
    return parts[0] ?? fallback;
}

function inPeriod(ts: number, start: Date, end: Date): boolean {
    return ts >= start.getTime() && ts <= end.getTime();
}

function netCashOutOnInstitution(
    e: Movement,
    institution: Account,
    userAccounts: Account[],
    splitRequests: SplitBundle | undefined,
    userExpenses: Movement[],
    userProfile: FinanceData['userProfile'],
    asOf: Date
): number {
    const splits = acceptedOutgoingSplits(splitRequests);

    if (String(e.accountId) === String(institution.id)) {
        const fullSplit = sumAcceptedSettledFullSplitForRelatedExpense(e, splits, userExpenses);
        const ratioBase = Number(e.amount) || 0;
        const ratio = ratioBase > 0 ? Math.max(0, ratioBase - fullSplit) / ratioBase : 1;
        const cutoffMonthKey = movementMonthKey(asOf);
        const instSplitThrough = sumAcceptedSettledInstallmentSplitThroughMonth(e.id, cutoffMonthKey, splits);
        return Math.max(0, ratioBase * ratio - instSplitThrough);
    }

    for (const card of userAccounts) {
        if (!isCreditCardType(card.type)) continue;
        if (String(card.linkedAccountId) !== String(institution.id)) continue;
        if (String(e.accountId) !== String(card.id)) continue;
        const fullSplit = sumAcceptedSettledFullSplitForRelatedExpense(e, splits, userExpenses);
        const ratioBase = Number(e.amount) || 0;
        const ratio = ratioBase > 0 ? Math.max(0, ratioBase - fullSplit) / ratioBase : 1;
        const cutoffMonthKey = movementMonthKey(asOf);
        const instSplitThrough = sumAcceptedSettledInstallmentSplitThroughMonth(e.id, cutoffMonthKey, splits);
        const creditOut = getCreditCardCumulativeCashOutThrough(e, card, asOf, userProfile);
        const amount = Math.max(0, creditOut * ratio - instSplitThrough);
        if (amount > 0) return amount;
    }

    return 0;
}

function resolveScopeInstitutions(data: FinanceData): Account[] {
    const viewerId = data.userProfile?.id ?? null;
    const list = scopeAccountsToViewer(data.userAccounts, viewerId);
    const primary = pickPrimaryCashAccounts(list, isCashBalanceAccountType);
    if (primary?.length === 1) {
        const inst = cashBalanceAccountForDisplay(primary[0], list) ?? primary[0];
        return [inst];
    }
    return list
        .filter((a) => isCashBalanceAccountType(a.type))
        .map((a) => cashBalanceAccountForDisplay(a, list) ?? a);
}

export function cashBalanceHistoryPeriodLabel(period: string, civilYear: number): string {
    if (isCivilYearPeriod(period)) return String(civilYear);
    const mi = monthIndexFromPeriod(period);
    if (mi < 0) return 'Período';
    return `${MONTH_NAMES[mi]}/${civilYear}`;
}

export function startOfCivilDay(year: number, monthIndex: number, day: number): Date {
    return new Date(year, monthIndex, day, 0, 0, 0, 0);
}

export function endOfCivilDay(year: number, monthIndex: number, day: number): Date {
    return new Date(year, monthIndex, day, 23, 59, 59, 999);
}

/** Instantâneo imediatamente antes do dia civil (saldo ao fim do dia anterior). */
export function endOfPreviousCivilDay(year: number, monthIndex: number, day: number): Date {
    return new Date(startOfCivilDay(year, monthIndex, day).getTime() - 1);
}

export function resolveCashBalanceHistoryDay(year: number, monthIndex: number, selectedDay: number | null): number {
    if (selectedDay != null && selectedDay >= 1) {
        const max = new Date(year, monthIndex + 1, 0).getDate();
        return Math.min(max, Math.max(1, selectedDay));
    }
    const today = new Date();
    if (today.getFullYear() === year && today.getMonth() === monthIndex) {
        return today.getDate();
    }
    return 1;
}

export function cashBalanceHistoryDayLabel(year: number, monthIndex: number, day: number): string {
    const d = new Date(year, monthIndex, day);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function collectCashBalanceLedgerEventsInRange(
    data: FinanceData,
    startDate: Date,
    endDate: Date
): CashBalanceLedgerEvent[] {
    const institutions = resolveScopeInstitutions(data);
    if (institutions.length === 0) return [];

    const asOf = new Date(endDate);
    const expenses = data.userExpenses ?? [];
    const gains = data.userGains ?? [];
    const events: CashBalanceLedgerEvent[] = [];
    const seen = new Set<string>();
    const scopeIds = new Set(institutions.map((i) => String(i.id)));

    for (const e of expenses) {
        if (movementSkipsAccountCashOut(e)) continue;
        const sortAt = movementDate(e).getTime();
        if (Number.isNaN(sortAt) || !inPeriod(sortAt, startDate, endDate)) continue;

        for (const inst of institutions) {
            const amount = netCashOutOnInstitution(
                e,
                inst,
                data.userAccounts,
                data.expenseSplitRequests,
                expenses,
                data.userProfile ?? null,
                asOf
            );
            if (amount <= 0) continue;
            const key = `out:${e.id}:${inst.id}:${e.accountId}`;
            if (seen.has(key)) continue;
            seen.add(key);

            const via = String(e.accountId) !== String(inst.id) ? String(e.accountId) : undefined;
            events.push({
                id: key,
                flow: 'out',
                movementId: String(e.id),
                sortAt,
                title: movementTitle(e, 'Saída'),
                amount,
                accountId: inst.id,
                viaAccountId: via
            });
        }
    }

    for (const g of gains) {
        if (isSplitReimbursementGain(g)) continue;
        if (!scopeIds.has(String(g.accountId))) continue;
        const sortAt = movementDate(g).getTime();
        if (Number.isNaN(sortAt) || !inPeriod(sortAt, startDate, endDate)) continue;
        const amount = Number(g.amount) || 0;
        if (amount <= 0) continue;
        const instId = String(g.accountId);
        const key = `in:${g.id}:${instId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        events.push({
            id: key,
            flow: 'in',
            movementId: String(g.id),
            sortAt,
            title: movementTitle(g, 'Entrada'),
            amount,
            accountId: instId
        });
    }

    events.sort((a, b) => a.sortAt - b.sortAt);
    return events;
}

/** Movimentos do saldo em conta em um único dia civil. */
export function collectCashBalanceLedgerEventsForDay(
    data: FinanceData,
    year: number,
    monthIndex: number,
    day: number
): CashBalanceLedgerEvent[] {
    const startDate = new Date(year, monthIndex, day, 0, 0, 0, 0);
    const endDate = endOfCivilDay(year, monthIndex, day);
    return collectCashBalanceLedgerEventsInRange(data, startDate, endDate);
}

/** Entradas e saídas do saldo em conta no período selecionado na interface. */
export function collectCashBalanceLedgerEvents(
    data: FinanceData,
    period: string,
    civilYear: number
): CashBalanceLedgerEvent[] {
    const { startDate, endDate } = getPeriodDateBounds(period, civilYear);
    const events = collectCashBalanceLedgerEventsInRange(data, startDate, endDate);
    events.sort((a, b) => b.sortAt - a.sortAt);
    return events;
}

/** @deprecated use collectCashBalanceLedgerEvents */
export function collectCashBalanceOutflowEvents(data: FinanceData, asOf: Date = new Date()): CashBalanceOutflowEvent[] {
    const month = asOf.getMonth();
    const period = `month-${month}`;
    return collectCashBalanceLedgerEvents(data, period, asOf.getFullYear())
        .filter((e) => e.flow === 'out')
        .map((e) => ({ ...e, expenseId: e.movementId }));
}