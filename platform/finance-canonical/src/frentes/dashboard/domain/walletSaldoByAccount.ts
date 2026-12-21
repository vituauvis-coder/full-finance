import { movementCivilDate } from '@motor/dinheiro/movement-date.js';
import { cashBalanceAccountForDisplay } from '@motor/dinheiro/wallet-institution-functions.js';
import { isCashBalanceAccountType } from '../../../lib/accounts';
import type { FinanceData, Movement } from '../../../lib/types/finance';
import { gainCountsAsIncome } from '../../dinheiro/domain/gainIncome';
import { buildDayDetailItemsTyped, type DayDetailItem } from './cashHeatmap';
import { resolveCashBalanceMonthAsOfDay } from './cashBalanceMonthHistory';
import { isSettledCashMovement } from './confirmedCashSaldo';
import { acceptedOutgoingSplits } from './splitRequestsForBalance';
import { isFutureCivilMonth, walletMonthFlowCarryBeforeCivilMonth } from './walletMonthFlowSaldo';
import { walletPrimaryCashFocusAccount } from '../../dinheiro/domain/walletCashBalance';

export type WalletSaldoByAccountSlice = {
    accountId: string;
    label: string;
    amount: number;
};

function flowForDayItem(kind: string, rateioDirection?: string): 'in' | 'out' {
    if (kind === 'gain') return 'in';
    if (kind === 'rateio' && rateioDirection === 'incoming') return 'in';
    return 'out';
}

function movementAccountIdFromItem(
    item: { id: string; kind: string; linkedCashAccountId?: string },
    data: FinanceData,
    gainsForLookup: Movement[]
): string | null {
    if (item.linkedCashAccountId) return String(item.linkedCashAccountId);
    const raw = item.id.includes(':') ? item.id.split(':').slice(-1)[0] : item.id;
    if (item.kind === 'gain') {
        const id = raw.startsWith('gain-') ? raw.slice(5) : raw;
        const gain =
            gainsForLookup.find((g) => String(g.id) === id) ??
            (data.userGains ?? []).find((g) => String(g.id) === id);
        return gain?.accountId != null ? String(gain.accountId) : null;
    }
    if (item.kind === 'expense') {
        const id = raw.startsWith('exp-') ? raw.slice(4) : raw;
        const exp = (data.userExpenses ?? []).find((e) => String(e.id) === id);
        return exp?.accountId != null ? String(exp.accountId) : null;
    }
    return null;
}

function mapSlices(amounts: Map<string, number>, labels: Map<string, string>): WalletSaldoByAccountSlice[] {
    const slices: WalletSaldoByAccountSlice[] = [];
    for (const [accountId, amount] of amounts) {
        if (!Number.isFinite(amount) || Math.abs(amount) < 0.005) continue;
        slices.push({
            accountId,
            label: labels.get(accountId) ?? 'Conta',
            amount
        });
    }
    slices.sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label, 'pt-BR'));
    return slices;
}

/**
 * Mês futuro: só entradas previstas no caixa (sem descontar saídas) — projeção do que vai entrar.
 */
function projectedIncomeSlices(
    data: FinanceData,
    year: number,
    monthIndex: number,
    gains: Movement[],
    carry: number,
    focus: ReturnType<typeof walletPrimaryCashFocusAccount>,
    throughDay?: number
): WalletSaldoByAccountSlice[] {
    const amounts = new Map<string, number>();
    const labels = new Map<string, string>();
    const accounts = data.userAccounts ?? [];

    if (carry !== 0 && focus) {
        const { id, label } = displayInstitutionId(data, String(focus.id));
        amounts.set(id, carry);
        labels.set(id, label);
    }

    const periodStart = new Date(year, monthIndex, 1, 0, 0, 0, 0);
    const periodEnd = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999);

    for (const g of gains) {
        if (!gainCountsAsIncome(g)) continue;
        const accountId = g.accountId;
        if (accountId == null || String(accountId).trim() === '') continue;
        const acc = accounts.find((a) => String(a.id) === String(accountId));
        if (!acc) continue;
        const inst = cashBalanceAccountForDisplay(acc, accounts) ?? acc;
        if (!isCashBalanceAccountType(inst.type)) continue;
        const d = movementCivilDate(g.date);
        if (Number.isNaN(d.getTime()) || d < periodStart || d > periodEnd) continue;
        if (throughDay != null && d.getDate() > throughDay) continue;
        const { id, label } = displayInstitutionId(data, String(accountId));
        amounts.set(id, (amounts.get(id) ?? 0) + (Number(g.amount) || 0));
        labels.set(id, label);
    }

    return mapSlices(amounts, labels);
}

function displayInstitutionId(data: FinanceData, accountId: string): { id: string; label: string } {
    const accounts = data.userAccounts ?? [];
    const acc = accounts.find((a) => String(a.id) === accountId);
    if (!acc) return { id: accountId, label: 'Conta' };
    const inst = cashBalanceAccountForDisplay(acc, accounts) ?? acc;
    const label = String(inst.name ?? acc.name ?? 'Conta').trim() || 'Conta';
    return { id: String(inst.id), label };
}

/**
 * Saldo em conta por instituição (confirmado no caixa), alinhado ao extrato.
 * Carry do mês anterior credita só na conta principal do foco.
 */
function itemCountsInWalletSaldo(
    item: {
        kind: string;
        ledgerCarryMonth?: boolean;
        cashOutConfirm?: unknown;
        rateioDirection?: string;
    },
    planning: boolean
): boolean {
    if (item.ledgerCarryMonth) return false;
    if (item.cashOutConfirm) return false;
    if (!planning) return false;
    if (item.kind === 'gain' || item.kind === 'expense') return true;
    if (item.kind === 'rateio' && item.rateioDirection === 'incoming') return true;
    return false;
}

function resolveWalletSaldoThroughDay(
    year: number,
    monthIndex: number,
    throughDay: number | undefined,
    now: Date
): number {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const planning = isFutureCivilMonth(year, monthIndex, now);
    return (
        throughDay ??
        (planning ? daysInMonth : resolveCashBalanceMonthAsOfDay(year, monthIndex, now))
    );
}

function applyWalletSaldoDayItems(
    amounts: Map<string, number>,
    labels: Map<string, string>,
    items: DayDetailItem[],
    data: FinanceData,
    gainsForLookup: Movement[],
    year: number,
    monthIndex: number,
    day: number,
    planning: boolean,
    focus: ReturnType<typeof walletPrimaryCashFocusAccount>,
    now: Date
): void {
    for (const item of items) {
        const settled = isSettledCashMovement(item, data, year, monthIndex, day, now);
        if (!settled && !itemCountsInWalletSaldo(item, planning)) continue;
        if (!settled && planning && item.kind === 'invoice') continue;
        const movementAccId =
            item.kind === 'invoice'
                ? focus
                    ? String(focus.id)
                    : null
                : movementAccountIdFromItem(item, data, gainsForLookup);
        if (!movementAccId) continue;
        const { id, label } = displayInstitutionId(data, movementAccId);
        const amt = Math.abs(Number(item.amount) || 0);
        const delta = flowForDayItem(item.kind, item.rateioDirection) === 'in' ? amt : -amt;
        amounts.set(id, (amounts.get(id) ?? 0) + delta);
        labels.set(id, label);
    }
}

function walletSaldoTotalFromSlices(amounts: Map<string, number>, labels: Map<string, string>): number {
    return mapSlices(amounts, labels).reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
}

/**
 * Saldo em conta ao fim de cada dia civil do mês (um passe; evita O(dias²) ao repetir
 * `computeWalletSaldoThroughCivilDay` por dia). **Deve** espelhar `computeWalletSaldoByAccount`
 * com `buildDayDetailItemsTyped` por dia — não usar mapa `buildMonthDayDetailItemsMap` alternativo.
 */
export function computeWalletSaldoThroughCivilDaysInMonth(
    data: FinanceData,
    year: number,
    monthIndex: number,
    opts?: { gainsInPeriod?: Movement[]; now?: Date }
): Map<number, number> {
    const accounts = data.userAccounts ?? [];
    const out = new Map<number, number>();
    if (!accounts.length) return out;

    const now = opts?.now ?? new Date();
    const planning = isFutureCivilMonth(year, monthIndex, now);
    const gainsForLookup = opts?.gainsInPeriod ?? data.userGains ?? [];
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const focus = walletPrimaryCashFocusAccount(data);

    if (planning) {
        const carry = walletMonthFlowCarryBeforeCivilMonth(data, year, monthIndex, undefined, now);
        for (let day = 1; day <= daysInMonth; day++) {
            const slices = projectedIncomeSlices(
                data,
                year,
                monthIndex,
                gainsForLookup,
                carry,
                focus,
                day
            );
            out.set(day, slices.reduce((acc, s) => acc + (Number(s.amount) || 0), 0));
        }
        return out;
    }

    const amounts = new Map<string, number>();
    const labels = new Map<string, string>();
    const carry = walletMonthFlowCarryBeforeCivilMonth(data, year, monthIndex, undefined, now);
    if (carry !== 0 && focus) {
        const { id, label } = displayInstitutionId(data, String(focus.id));
        amounts.set(id, (amounts.get(id) ?? 0) + carry);
        labels.set(id, label);
    }

    const splitRequests = acceptedOutgoingSplits(data.expenseSplitRequests);
    const dayOpts = {
        cashSaldo: true as const,
        splitRequests,
        userProfile: data.userProfile ?? null
    };
    const expenses = data.userExpenses ?? [];
    const gains = gainsForLookup;

    for (let day = 1; day <= daysInMonth; day++) {
        const items = buildDayDetailItemsTyped(
            expenses,
            gains,
            accounts,
            year,
            monthIndex,
            day,
            dayOpts
        );
        applyWalletSaldoDayItems(
            amounts,
            labels,
            items,
            data,
            gainsForLookup,
            year,
            monthIndex,
            day,
            planning,
            focus,
            now
        );
        out.set(day, walletSaldoTotalFromSlices(amounts, labels));
    }
    return out;
}

/** Saldo em conta ao fim do dia: soma das instituições com saldo (mesma regra das pílulas e do extrato). */
export function computeWalletSaldoThroughCivilDay(
    data: FinanceData,
    year: number,
    monthIndex: number,
    throughDay?: number,
    opts?: { gainsInPeriod?: Movement[]; now?: Date }
): number {
    const now = opts?.now ?? new Date();
    const lastDay = resolveWalletSaldoThroughDay(year, monthIndex, throughDay, now);
    const slices = computeWalletSaldoByAccount(data, year, monthIndex, lastDay, opts);
    return slices.reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
}

export function computeWalletSaldoByAccount(
    data: FinanceData,
    year: number,
    monthIndex: number,
    throughDay?: number,
    opts?: { gainsInPeriod?: Movement[]; now?: Date }
): WalletSaldoByAccountSlice[] {
    const accounts = data.userAccounts ?? [];
    if (!accounts.length) return [];

    const now = opts?.now ?? new Date();
    const planning = isFutureCivilMonth(year, monthIndex, now);
    const gainsForLookup = opts?.gainsInPeriod ?? data.userGains ?? [];

    const amounts = new Map<string, number>();
    const labels = new Map<string, string>();

    const carry = walletMonthFlowCarryBeforeCivilMonth(data, year, monthIndex, undefined, now);
    const focus = walletPrimaryCashFocusAccount(data);
    if (carry !== 0 && focus) {
        const { id, label } = displayInstitutionId(data, String(focus.id));
        amounts.set(id, (amounts.get(id) ?? 0) + carry);
        labels.set(id, label);
    }

    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const lastDay =
        throughDay ??
        (planning ? daysInMonth : resolveCashBalanceMonthAsOfDay(year, monthIndex, now));

    if (planning) {
        return projectedIncomeSlices(data, year, monthIndex, gainsForLookup, carry, focus, lastDay);
    }

    const splitRequests = acceptedOutgoingSplits(data.expenseSplitRequests);
    const dayOpts = {
        cashSaldo: true as const,
        splitRequests,
        userProfile: data.userProfile ?? null
    };

    const expenses = data.userExpenses ?? [];
    const gains = gainsForLookup;

    for (let day = 1; day <= lastDay; day++) {
        const items = buildDayDetailItemsTyped(expenses, gains, accounts, year, monthIndex, day, dayOpts);
        applyWalletSaldoDayItems(
            amounts,
            labels,
            items,
            data,
            gainsForLookup,
            year,
            monthIndex,
            day,
            planning,
            focus,
            now
        );
    }

    return mapSlices(amounts, labels);
}

/** Total de entradas previstas no caixa (mês futuro) ou extrato confirmado. */
export function computeWalletPlanningSaldoEmContaTotal(
    data: FinanceData,
    year: number,
    monthIndex: number,
    opts?: { gainsInPeriod?: Movement[]; now?: Date }
): number {
    const slices = computeWalletSaldoByAccount(data, year, monthIndex, undefined, opts);
    return slices.reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
}