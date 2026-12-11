import {
    isPeriodConfirmedForDebit,
    parseCashOutConfirmedPeriods
} from '../dinheiro/cash-out-periods.js';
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