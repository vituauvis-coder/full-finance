import {
    isPeriodConfirmedForDebit,
    parseCashOutConfirmedPeriods
} from '../dinheiro/cash-out-periods.js';
import { monthKeyFromDate, monthKeyFromDayKey, monthKeysInclusive } from './trip-reserve-pace-engine.js';
import { installmentCount, expenseAmount, paidFromCofrinho } from './trip-expense-payment.js';

const SOURCES = new Set(['cofrinho', 'renda_mensal', 'outra']);

function sourceOf(raw, fallback) {
    return SOURCES.has(raw) ? raw : fallback;
}

function addMonths(dayKey, count) {
    const [y, m, d] = dayKey.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1 + count, d));
    const yy = date.getUTCFullYear();
    const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(date.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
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

export function installmentShares(expense) {
    const total = expenseAmount(expense);
    const n = installmentCount(expense);
    const totalCents = Math.round(total * 100);
    const baseCents = n > 0 ? Math.floor(totalCents / n) : totalCents;
    const lastCents = n > 0 ? totalCents - baseCents * (n - 1) : totalCents;
    const start = String(expense?.spentOn ?? expense?.spent_on ?? '2026-01-01').slice(0, 10);
    const suggested = suggestedFunding(expense);
    const map = expense?.installmentFunding ?? {};
    const shares = [];
    for (let i = 0; i < n; i += 1) {
        const dueKey = addMonths(start, i);
        const mapped = map[dueKey];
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

export function externalConfirmedAmount(expense) {
    return installmentShares(expense)
        .filter((share) => share.confirmed && share.source !== 'cofrinho')
        .reduce((sum, share) => sum + share.amount, 0);
}

function roundMoney(value) {
    return Math.round(value * 100) / 100;
}

export function accumulationFigures({ totalCaps, expenses, saldoDisponivel, usadoViagem }) {
    const external = (expenses ?? []).reduce((sum, expense) => sum + externalConfirmedAmount(expense), 0);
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

export function paidAmount(expense, financeLine) {
    if (!financeLine) return 0;
    const shares = installmentShares(expense);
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