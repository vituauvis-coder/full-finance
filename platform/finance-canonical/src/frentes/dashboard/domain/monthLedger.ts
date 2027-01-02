import type { Account, Movement } from '../../../lib/types/finance';
import type { DayDetailItem } from '../types/cashHeatmap';
import { buildMonthDayDetailItemsMap } from '@motor/dinheiro/cash-heatmap.js';
import type { BuildDayDetailOptions } from './cashHeatmap';
import { resolveCashBalanceMonthAsOfDay } from './cashBalanceMonthHistory';
import { compareExtratoLedgerItems } from './ledgerItemSort';
import { walletMonthReceivesCarryFromPreviousMonth } from './walletMonthFlowSaldo';
import { roundMoneyHalfUp } from '../../presentation/canonicalMoney';

/** Dias exibidos no extrato: passado inteiro; corrente até hoje; futuro = mês inteiro (planejamento). */
export function ledgerMonthDayNumbers(year: number, monthIndex: number, now = new Date()): number[] {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    if (year > now.getFullYear() || (year === now.getFullYear() && monthIndex > now.getMonth())) {
        return Array.from({ length: daysInMonth }, (_, i) => i + 1);
    }
    const through = resolveCashBalanceMonthAsOfDay(year, monthIndex, now);
    return Array.from({ length: through }, (_, i) => i + 1);
}

export type LedgerItem = DayDetailItem & { day: number; monthIndex?: number };

/** Uma linha no extrato para o saldo herdado (entrada se positivo, saída se negativo). */
export function buildMonthCarryLedgerItem(
    carryAmount: number,
    year: number,
    monthIndex: number
): LedgerItem | null {
    const rounded = roundMoneyHalfUp(carryAmount);
    if (!Number.isFinite(rounded) || rounded === 0) return null;
    if (!walletMonthReceivesCarryFromPreviousMonth(year, monthIndex)) return null;
    const positive = rounded > 0;
    return {
        id: `carry-${year}-${monthIndex}`,
        kind: positive ? 'gain' : 'expense',
        title: positive ? 'Saldo do mês anterior' : 'Saldo negativo herdado',
        amount: Math.abs(rounded),
        bank: '',
        tag: 'Herdado · caixa',
        status: 'Confirmado',
        pending: false,
        ledgerCarryMonth: true,
        day: 0,
        monthIndex
    };
}

export function buildYearLedgerItems(
    expenses: Movement[],
    gains: Movement[],
    accounts: Account[],
    year: number,
    filterMonthIndex?: number | null,
    dayDetailOptions?: BuildDayDetailOptions
): LedgerItem[] {
    const months =
        filterMonthIndex != null && filterMonthIndex >= 0 && filterMonthIndex <= 11
            ? [filterMonthIndex]
            : Array.from({ length: 12 }, (_, i) => i);
    const out: LedgerItem[] = [];
    const now = new Date();
    const extrato = Boolean(dayDetailOptions?.extrato);
    const cashSaldo = Boolean(dayDetailOptions?.cashSaldo);
    const useSplits =
        (extrato || cashSaldo) && (dayDetailOptions?.splitRequests?.length ?? 0) > 0;
    for (const monthIndex of months) {
        const days = ledgerMonthDayNumbers(year, monthIndex, now);
        const byDay = buildMonthDayDetailItemsMap(
            expenses,
            gains,
            accounts,
            year,
            monthIndex,
            {
                includeCofrinhoOutflows: extrato,
                extrato,
                cashSaldo,
                splitRequests: useSplits ? dayDetailOptions?.splitRequests : undefined,
                allExpenses: expenses,
                userProfile: dayDetailOptions?.userProfile ?? null
            },
            days
        );
        for (const [day, rowItems] of byDay) {
            for (const it of rowItems) {
                out.push({ ...it, id: `${monthIndex}:${day}:${it.id}`, day, monthIndex });
            }
        }
    }
    out.sort(compareExtratoLedgerItems);
    return out;
}

export function buildMonthLedgerItems(
    expenses: Movement[],
    gains: Movement[],
    accounts: Account[],
    year: number,
    monthIndex: number,
    filterDay?: number | null,
    dayDetailOptions?: BuildDayDetailOptions
): LedgerItem[] {
    const days =
        filterDay != null ? [filterDay] : ledgerMonthDayNumbers(year, monthIndex, new Date());
    const extrato = Boolean(dayDetailOptions?.extrato);
    const cashSaldo = Boolean(dayDetailOptions?.cashSaldo);
    const useSplits =
        (extrato || cashSaldo) && (dayDetailOptions?.splitRequests?.length ?? 0) > 0;
    const byDay = buildMonthDayDetailItemsMap(
        expenses,
        gains,
        accounts,
        year,
        monthIndex,
        {
            includeCofrinhoOutflows: extrato,
            extrato,
            cashSaldo,
            splitRequests: useSplits ? dayDetailOptions?.splitRequests : undefined,
            allExpenses: expenses,
            userProfile: dayDetailOptions?.userProfile ?? null
        },
        days
    );
    const out: LedgerItem[] = [];
    for (const [day, rowItems] of byDay) {
        for (const it of rowItems) {
            out.push({ ...it, id: `${day}:${it.id}`, day });
        }
    }
    out.sort(compareExtratoLedgerItems);
    return out;
}