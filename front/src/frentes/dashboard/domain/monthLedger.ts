import type { Account, Movement } from '../../../lib/types/finance';
import type { DayDetailItem } from '../types/cashHeatmap';
import { buildDayDetailItemsTyped, type BuildDayDetailOptions } from './cashHeatmap';
import { resolveCashBalanceMonthAsOfDay } from './cashBalanceMonthHistory';
import { compareExtratoLedgerItems } from './ledgerItemSort';
import { walletMonthReceivesCarryFromPreviousMonth } from './walletMonthFlowSaldo';

/** Dias exibidos no extrato (visão mês): até hoje no mês corrente; mês passado inteiro; mês futuro vazio. */
export function ledgerMonthDayNumbers(year: number, monthIndex: number, now = new Date()): number[] {
    if (year > now.getFullYear() || (year === now.getFullYear() && monthIndex > now.getMonth())) {
        return [];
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
    if (!Number.isFinite(carryAmount) || carryAmount === 0) return null;
    if (!walletMonthReceivesCarryFromPreviousMonth(year, monthIndex)) return null;
    const positive = carryAmount > 0;
    return {
        id: `carry-${year}-${monthIndex}`,
        kind: positive ? 'gain' : 'expense',
        title: positive ? 'Saldo do mês anterior' : 'Saldo negativo herdado',
        amount: Math.abs(carryAmount),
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
    for (const monthIndex of months) {
        for (const day of ledgerMonthDayNumbers(year, monthIndex, now)) {
            for (const it of buildDayDetailItemsTyped(
                expenses,
                gains,
                accounts,
                year,
                monthIndex,
                day,
                dayDetailOptions
            )) {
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
    const out: LedgerItem[] = [];
    for (const day of days) {
        for (const it of buildDayDetailItemsTyped(
            expenses,
            gains,
            accounts,
            year,
            monthIndex,
            day,
            dayDetailOptions
        )) {
            out.push({ ...it, id: `${day}:${it.id}`, day });
        }
    }
    out.sort(compareExtratoLedgerItems);
    return out;
}