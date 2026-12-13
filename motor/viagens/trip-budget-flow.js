import {
    calendarDayKeyFromDate,
    isPeriodConfirmedForDebit,
    parseCashOutConfirmedPeriods
} from '../dinheiro/cash-out-periods.js';
import { getInstallmentDueDates } from '../dinheiro/credit-installments.js';
import { monthKeyFromDate, monthKeyFromDayKey, monthKeysInclusive } from './trip-reserve-pace-engine.js';
import { installmentCount, expenseAmount, paidFromCofrinho } from './trip-expense-payment.js';

const SOURCES = new Set(['cofrinho', 'renda_mensal', 'outra']);

function sourceOf(raw, fallback) {
    return SOURCES.has(raw) ? raw : fallback;
}

function addMonths(dayKey, count) {
    const [y, m, d] = String(dayKey).split('-').map(Number);
    if (!y || !m || !d) return String(dayKey).slice(0, 10);
    const monthIndex = m - 1 + count;
    const year = y + Math.floor(monthIndex / 12);
    const month = ((monthIndex % 12) + 12) % 12;
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const day = Math.min(d, lastDay);
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function readCardDay(value) {
    if (value == null || value === '') return null;
    const n = typeof value === 'number' && Number.isFinite(value) ? value : parseInt(String(value).trim(), 10);
    if (!Number.isFinite(n) || n < 1 || n > 31) return null;
    return n;
}

function readCardDays(source) {
    if (!source || typeof source !== 'object') return null;
    const closeDay = readCardDay(source.closeDay ?? source.closingDay);
    const dueDay = readCardDay(source.dueDay ?? source.dueDate);
    if (closeDay == null || dueDay == null) return null;
    return { closeDay, dueDay };
}

function shareDueKeys(start, count, expense, cardAccount) {
    const days = readCardDays(cardAccount) ?? readCardDays(expense?.account) ?? readCardDays(expense);
    if (days) {
        const dates = getInstallmentDueDates(start, count, days.closeDay, days.dueDay);
        if (dates.length === count && dates.every((date) => !Number.isNaN(date.getTime()))) {
            return dates.map((date) => calendarDayKeyFromDate(date));
        }
    }
    const keys = [];
    for (let i = 0; i < count; i += 1) keys.push(addMonths(start, i));
    return keys;
}

export function suggestedFunding(expense) {
    if (paidFromCofrinho(expense)) {
        return { fundingSource: 'cofrinho', fundingConfirmed: true };
    }
    return {
        fundingSource: sourceOf(expense?.fundingSource, 'renda_mensal'),
        fundingConfirmed: expense?.fundingConfirmed === true
    };
}

export function installmentShares(expense, cardAccount = null) {
    const total = expenseAmount(expense);
    const n = installmentCount(expense);
    const totalCents = Math.round(total * 100);
    const baseCents = n > 0 ? Math.floor(totalCents / n) : totalCents;
    const lastCents = n > 0 ? totalCents - baseCents * (n - 1) : totalCents;
    const start = String(expense?.spentOn ?? expense?.spent_on ?? '2026-01-01').slice(0, 10);
    const suggested = suggestedFunding(expense);
    const map = expense?.installmentFunding ?? {};
    const dueKeys = shareDueKeys(start, n, expense, cardAccount);
    const shares = [];
    for (let i = 0; i < n; i += 1) {
        const dueKey = dueKeys[i];
        const anniversaryKey = addMonths(start, i);
        const mapped = map[dueKey] ?? (anniversaryKey !== dueKey ? map[anniversaryKey] : undefined);
        const source = sourceOf(mapped, suggested.fundingSource);
        const confirmed = mapped ? true : suggested.fundingConfirmed;
        const shareCents = i === n - 1 ? lastCents : baseCents;
        shares.push({
            dueKey,
            amount: shareCents / 100,
            source,
            confirmed
        });
    }
    return shares;
}

export function externalConfirmedAmount(expense, cardAccount = null) {
    return installmentShares(expense, cardAccount)
        .filter((share) => share.confirmed && share.source !== 'cofrinho')
        .reduce((sum, share) => sum + share.amount, 0);
}

function roundMoney(value) {
    return Math.round(value * 100) / 100;
}

export function accumulationFigures({ totalCaps, expenses, saldoDisponivel, usadoViagem, cardAccountFor }) {
    const external = (expenses ?? []).reduce((sum, expense) => {
        const card = typeof cardAccountFor === 'function' ? cardAccountFor(expense) : null;
        return sum + externalConfirmedAmount(expense, card);
    }, 0);
    const meta = roundMoney(Math.max(0, Number(totalCaps) - external));
    const saldo = roundMoney(Number(saldoDisponivel) || 0);
    const usado = roundMoney(Math.max(0, Number(usadoViagem) || 0));
    const acumulado = roundMoney(saldo + usado);
    return {
        meta,
        saldoDisponivel: saldo,
        usadoViagem: usado,
        acumulado,
        faltaJuntar: roundMoney(Math.max(0, meta - acumulado))
    };
}

export function availabilityDay(deposits) {
    const counts = new Map();
    let latestKey = '';
    let latestDay = 1;
    for (const deposit of deposits ?? []) {
        const key = String(deposit.recordedOn ?? deposit.recorded_on ?? '');
        const day = Number(key.slice(8, 10));
        if (day < 1 || day > 31) continue;
        counts.set(day, (counts.get(day) ?? 0) + 1);
        if (key >= latestKey) {
            latestKey = key;
            latestDay = day;
        }
    }
    if (!counts.size) return 1;
    let bestDay = latestDay;
    let bestCount = -1;
    for (const [day, count] of counts) {
        if (count > bestCount) {
            bestDay = day;
            bestCount = count;
        }
    }
    const tied = [...counts.entries()].filter(([, count]) => count === bestCount);
    if (tied.length > 1) return latestDay;
    return bestDay;
}

export function contributionMonthKeys({ now, startsOn, deposits }) {
    const from = monthKeyFromDate(now);
    const tripMonth = monthKeyFromDayKey(startsOn);
    if (!tripMonth) return [];
    const day = availabilityDay(deposits);
    const embarkDay = Number(String(startsOn).slice(8, 10));
    const lastMonth = embarkDay >= day ? tripMonth : previousMonthKey(tripMonth);
    if (!lastMonth || lastMonth < from) return [];
    return monthKeysInclusive(from, lastMonth);
}

function previousMonthKey(monthKey) {
    const [year, month] = monthKey.split('-').map(Number);
    if (month === 1) return `${year - 1}-12`;
    return `${year}-${String(month - 1).padStart(2, '0')}`;
}

export function monthEffort({ aporteRealizado, aportePrevisto, externalDue, cofrinhoDue }) {
    const realizado = Math.max(0, Number(aporteRealizado) || 0);
    const previsto = Math.max(0, Number(aportePrevisto) || 0);
    const aporte = realizado > 0 ? realizado : previsto;
    const external = Math.max(0, Number(externalDue) || 0);
    return {
        aporte,
        externalDue: external,
        cofrinhoDue: Math.max(0, Number(cofrinhoDue) || 0),
        effort: Math.round((aporte + external) * 100) / 100
    };
}

function cardForPaidAmount(financeLine, cardAccount) {
    if (readCardDays(financeLine?.account)) return financeLine.account;
    if (readCardDays(financeLine)) return financeLine;
    return cardAccount ?? null;
}

export function paidAmount(expense, financeLine, cardAccount = null) {
    if (!financeLine) return 0;
    const shares = installmentShares(expense, cardForPaidAmount(financeLine, cardAccount));
    if (shares.length < 2) {
        return financeLine.isPaid === true ? expenseAmount(expense) : 0;
    }
    const confirmed = parseCashOutConfirmedPeriods(financeLine);
    let paid = 0;
    for (const share of shares) {
        const due = new Date(`${share.dueKey}T12:00:00`);
        if (isPeriodConfirmedForDebit(confirmed, due)) paid += share.amount;
    }
    return Math.round(paid * 100) / 100;
}