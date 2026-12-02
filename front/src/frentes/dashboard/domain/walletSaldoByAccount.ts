import { cashBalanceAccountForDisplay } from '@motor/dinheiro/wallet-institution-functions.js';
import type { FinanceData } from '../../../lib/types/finance';
import { resolveCashBalanceMonthAsOfDay } from './cashBalanceMonthHistory';
import { buildDayDetailItemsTyped } from './cashHeatmap';
import { isSettledCashMovement } from './confirmedCashSaldo';
import { acceptedOutgoingSplits } from './splitRequestsForBalance';
import { walletMonthFlowCarryBeforeCivilMonth } from './walletMonthFlowSaldo';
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
    item: { id: string; kind: string },
    data: FinanceData
): string | null {
    const raw = item.id.includes(':') ? item.id.split(':').slice(-1)[0] : item.id;
    if (item.kind === 'gain') {
        const id = raw.startsWith('gain-') ? raw.slice(5) : raw;
        const gain = (data.userGains ?? []).find((g) => String(g.id) === id);
        return gain?.accountId != null ? String(gain.accountId) : null;
    }
    if (item.kind === 'expense') {
        const id = raw.startsWith('exp-') ? raw.slice(4) : raw;
        const exp = (data.userExpenses ?? []).find((e) => String(e.id) === id);
        return exp?.accountId != null ? String(exp.accountId) : null;
    }
    return null;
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
export function computeWalletSaldoByAccount(
    data: FinanceData,
    year: number,
    monthIndex: number,
    throughDay?: number
): WalletSaldoByAccountSlice[] {
    const accounts = data.userAccounts ?? [];
    if (!accounts.length) return [];

    const amounts = new Map<string, number>();
    const labels = new Map<string, string>();

    const carry = walletMonthFlowCarryBeforeCivilMonth(data, year, monthIndex);
    const focus = walletPrimaryCashFocusAccount(data);
    if (carry !== 0 && focus) {
        const { id, label } = displayInstitutionId(data, String(focus.id));
        amounts.set(id, (amounts.get(id) ?? 0) + carry);
        labels.set(id, label);
    }

    const lastDay = throughDay ?? resolveCashBalanceMonthAsOfDay(year, monthIndex);
    const splitRequests = acceptedOutgoingSplits(data.expenseSplitRequests);
    const dayOpts = { cashSaldo: true as const, splitRequests };

    const expenses = data.userExpenses ?? [];
    const gains = data.userGains ?? [];

    for (let day = 1; day <= lastDay; day++) {
        const items = buildDayDetailItemsTyped(expenses, gains, accounts, year, monthIndex, day, dayOpts);
        for (const item of items) {
            if (!isSettledCashMovement(item, data, year, monthIndex, day)) continue;
            const movementAccId = movementAccountIdFromItem(item, data);
            if (!movementAccId) continue;
            const { id, label } = displayInstitutionId(data, movementAccId);
            const amt = Math.abs(Number(item.amount) || 0);
            const delta = flowForDayItem(item.kind, item.rateioDirection) === 'in' ? amt : -amt;
            amounts.set(id, (amounts.get(id) ?? 0) + delta);
            labels.set(id, label);
        }
    }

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