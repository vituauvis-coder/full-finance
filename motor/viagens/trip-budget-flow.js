import {
    calendarDayKeyFromDate,
    isPeriodConfirmedForDebit,
    parseCashOutConfirmedPeriods
} from '../dinheiro/cash-out-periods.js';
import { getInstallmentDueDates } from '../dinheiro/credit-installments.js';
import {
    availabilityDay,
    contributionMonthKeys,
    monthKeyFromDayKey,
    monthKeysInclusive
} from './trip-reserve-pace-engine.js';
import { installmentCount, expenseAmount, paidFromCofrinho } from './trip-expense-payment.js';

export { availabilityDay, contributionMonthKeys };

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

/** Identidade estável da parcela: número 1..n, independente do vencimento. */
export function installmentIndexKey(index) {
    return String(index + 1);
}

function fundingMap(expense) {
    const map = expense?.installmentFunding ?? expense?.installment_funding;
    return map && typeof map === 'object' ? map : {};
}

/**
 * Lê a origem gravada da parcela.
 * Ordem: número da parcela, dueKey atual. Não herda aniversário da compra.
 */
export function mappedInstallmentSource(expense, dueKey, index) {
    const map = fundingMap(expense);
    const byIndex = map[installmentIndexKey(index)];
    if (SOURCES.has(byIndex)) return byIndex;
    const byDue = map[dueKey];
    if (SOURCES.has(byDue)) return byDue;
    return undefined;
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

function mappedSourcesForExpense(expense, dueKeys, n) {
    const sources = [];
    for (let i = 0; i < n; i += 1) {
        const mapped = mappedInstallmentSource(expense, dueKeys[i], i);
        if (mapped) sources.push(mapped);
    }
    return sources;
}

/** Origem da compra: vale para todas as parcelas, salvo histórico com fontes diferentes. */
function purchaseWideSource(expense, dueKeys, n) {
    if (n <= 1) return null;
    const mapped = mappedSourcesForExpense(expense, dueKeys, n);
    const unique = [...new Set(mapped)];
    if (unique.length > 1) return null;
    if (unique.length === 1) return unique[0];
    if (expense?.fundingConfirmed === true) {
        return sourceOf(expense?.fundingSource, suggestedFunding(expense).fundingSource);
    }
    if (paidFromCofrinho(expense)) return 'cofrinho';
    return null;
}

export function installmentShares(expense, cardAccount = null) {
    const total = expenseAmount(expense);
    const n = installmentCount(expense);
    const totalCents = Math.round(total * 100);
    const baseCents = n > 0 ? Math.floor(totalCents / n) : totalCents;
    const lastCents = n > 0 ? totalCents - baseCents * (n - 1) : totalCents;
    const start = String(expense?.spentOn ?? expense?.spent_on ?? '2026-01-01').slice(0, 10);
    const suggested = suggestedFunding(expense);
    const dueKeys = shareDueKeys(start, n, expense, cardAccount);
    const wholeSource = purchaseWideSource(expense, dueKeys, n);
    const shares = [];
    for (let i = 0; i < n; i += 1) {
        const dueKey = dueKeys[i];
        const mapped = n > 1 ? mappedInstallmentSource(expense, dueKey, i) : undefined;
        const source = sourceOf(mapped, wholeSource ?? suggested.fundingSource);
        let confirmed = false;
        if (n <= 1) {
            confirmed = suggested.fundingConfirmed;
        } else if (mapped || wholeSource) {
            confirmed = true;
        }
        const shareCents = i === n - 1 ? lastCents : baseCents;
        shares.push({
            index: i + 1,
            indexKey: installmentIndexKey(i),
            dueKey,
            amount: shareCents / 100,
            source,
            confirmed,
            suggested: !mapped && !wholeSource && n > 1
        });
    }
    return shares;
}

export function rekeyInstallmentFunding(expense, nextExpense, cardAccount = null, nextCardAccount = cardAccount) {
    const n = installmentCount(nextExpense);
    if (n <= 1) return {};
    const oldShares = installmentShares(expense, cardAccount);
    const nextMap = {};
    for (let i = 0; i < n; i += 1) {
        const previous = oldShares[i];
        if (!previous?.confirmed) continue;
        const source = mappedInstallmentSource(expense, previous.dueKey, i) ?? previous.source;
        if (SOURCES.has(source)) nextMap[installmentIndexKey(i)] = source;
    }
    return nextMap;
}

export function confirmOriginPatch(expense, cardAccount, draft) {
    const n = installmentCount(expense);
    const defaultSource = sourceOf(draft?.defaultSource, suggestedFunding(expense).fundingSource);
    if (n <= 1) {
        return {
            fundingSource: defaultSource,
            fundingConfirmed: true
        };
    }
    const shares = installmentShares(expense, cardAccount);
    const draftShares = draft?.shares ?? {};
    const installmentFunding = {};
    for (const share of shares) {
        const drafted = draftShares[share.indexKey] ?? draftShares[share.dueKey];
        if (SOURCES.has(drafted)) {
            installmentFunding[share.indexKey] = drafted;
            continue;
        }
        if (share.confirmed) {
            const kept = mappedInstallmentSource(expense, share.dueKey, share.index - 1) ?? share.source;
            if (SOURCES.has(kept)) installmentFunding[share.indexKey] = kept;
        }
    }
    const confirmedSources = shares
        .map((share) => installmentFunding[share.indexKey])
        .filter((source) => SOURCES.has(source));
    const allConfirmed = confirmedSources.length === shares.length;
    const unanimous = allConfirmed && confirmedSources.every((source) => source === confirmedSources[0]);
    return {
        fundingSource: unanimous ? confirmedSources[0] : defaultSource,
        fundingConfirmed: allConfirmed,
        installmentFunding
    };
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

export function fundingFigures({ expenses, cardAccountFor, retiradaEfetiva = 0 }) {
    let origemCofrinhoConfirmada = 0;
    let origemExternaConfirmada = 0;
    let origemPendente = 0;
    for (const expense of expenses ?? []) {
        const card = typeof cardAccountFor === 'function' ? cardAccountFor(expense) : null;
        for (const share of installmentShares(expense, card)) {
            if (!share.confirmed) origemPendente += share.amount;
            else if (share.source === 'cofrinho') origemCofrinhoConfirmada += share.amount;
            else origemExternaConfirmada += share.amount;
        }
    }
    return {
        origemCofrinhoConfirmada: roundMoney(origemCofrinhoConfirmada),
        retiradaEfetiva: roundMoney(Math.max(0, Number(retiradaEfetiva) || 0)),
        origemExternaConfirmada: roundMoney(origemExternaConfirmada),
        origemPendente: roundMoney(origemPendente)
    };
}

export function monthFundingDues(expenses, monthKey, cardAccountFor = () => null) {
    let rendaDue = 0;
    let outraDue = 0;
    let origemCofrinhoConfirmada = 0;
    let origemPendente = 0;
    for (const expense of expenses ?? []) {
        const card = typeof cardAccountFor === 'function' ? cardAccountFor(expense) : null;
        for (const share of installmentShares(expense, card)) {
            if (!share.dueKey.startsWith(monthKey)) continue;
            if (!share.confirmed) origemPendente += share.amount;
            else if (share.source === 'renda_mensal') rendaDue += share.amount;
            else if (share.source === 'outra') outraDue += share.amount;
            else if (share.source === 'cofrinho') origemCofrinhoConfirmada += share.amount;
        }
    }
    rendaDue = roundMoney(rendaDue);
    outraDue = roundMoney(outraDue);
    origemCofrinhoConfirmada = roundMoney(origemCofrinhoConfirmada);
    origemPendente = roundMoney(origemPendente);
    return {
        rendaDue,
        outraDue,
        externalDue: roundMoney(rendaDue + outraDue),
        origemCofrinhoConfirmada,
        origemPendente,
        cofrinhoDue: roundMoney(origemCofrinhoConfirmada + origemPendente)
    };
}

export function retiradasEfetivasByMonth(financeLines = []) {
    const byMonth = {};
    for (const line of financeLines ?? []) {
        if (line?.ledgerKind !== 'gasto_cofrinho' || !line?.tripExpenseId) continue;
        const month = String(line.date ?? '').slice(0, 7);
        if (month.length !== 7) continue;
        byMonth[month] = roundMoney((byMonth[month] ?? 0) + (Number(line.amount) || 0));
    }
    return byMonth;
}

function minMonthKey(a, b) {
    return String(a).localeCompare(String(b)) <= 0 ? a : b;
}

function maxMonthKey(a, b) {
    return String(a).localeCompare(String(b)) >= 0 ? a : b;
}

export function monthlyPlanMonthKeys({
    expenses,
    currentMonthKey,
    endsOn,
    cardAccountFor = () => null
} = {}) {
    const set = new Set();
    for (const expense of expenses ?? []) {
        const card = typeof cardAccountFor === 'function' ? cardAccountFor(expense) : null;
        for (const share of installmentShares(expense, card)) {
            const month = String(share.dueKey ?? '').slice(0, 7);
            if (month.length === 7) set.add(month);
        }
    }
    const fallback = currentMonthKey || monthKeyFromDayKey(endsOn) || '';
    if (!set.size && fallback) set.add(fallback);
    const shareMonths = [...set].sort();
    const firstShare = shareMonths[0] ?? fallback;
    const lastShare = shareMonths.at(-1) ?? fallback;
    const tripEnd = monthKeyFromDayKey(endsOn) ?? lastShare;
    const from = minMonthKey(currentMonthKey || firstShare, firstShare);
    const to = maxMonthKey(tripEnd || lastShare, lastShare);
    if (!from || !to) return [];
    return monthKeysInclusive(from, to);
}

export function buildMonthlyPlanRows({
    expenses,
    financeLines = [],
    depositsByMonth = {},
    contributionMonthKeys: contributionKeys = [],
    monthlyNeed = 0,
    currentMonthKey,
    startsOn,
    endsOn,
    cardAccountFor = () => null
} = {}) {
    const contributionSet = new Set(contributionKeys);
    const embarkMonth = monthKeyFromDayKey(startsOn);
    const retiradas = retiradasEfetivasByMonth(financeLines);
    return monthlyPlanMonthKeys({
        expenses,
        currentMonthKey,
        endsOn,
        cardAccountFor
    }).map((monthKey) => {
        const dues = monthFundingDues(expenses, monthKey, cardAccountFor);
        const aporteRealizado = roundMoney(Number(depositsByMonth[monthKey]) || 0);
        const aportePrevisto = contributionSet.has(monthKey) ? roundMoney(Number(monthlyNeed) || 0) : 0;
        const effort = monthEffort({
            aporteRealizado,
            aportePrevisto,
            externalDue: dues.externalDue,
            cofrinhoDue: 0
        });
        return {
            monthKey,
            embark: embarkMonth === monthKey,
            contributionMonth: contributionSet.has(monthKey),
            aportePrevisto,
            aporteRealizado,
            externalDue: dues.externalDue,
            origemCofrinhoConfirmada: dues.origemCofrinhoConfirmada,
            origemPendente: dues.origemPendente,
            retiradaEfetiva: roundMoney(Number(retiradas[monthKey]) || 0),
            effort: effort.effort
        };
    });
}

export function expenseLaunchView(expense, cardAccount = null, financeLine = null) {
    const shares = installmentShares(expense, cardAccount);
    const pendingCount = shares.filter((share) => !share.confirmed).length;
    const confirmed = shares.filter((share) => share.confirmed);
    const sources = [...new Set(confirmed.map((share) => share.source))];
    let originLabel = 'Origem pendente';
    if (pendingCount === 0 && sources.length === 1) {
        originLabel =
            sources[0] === 'cofrinho' ? 'Cofrinho' : sources[0] === 'renda_mensal' ? 'Renda mensal' : 'Outra fonte';
    } else if (pendingCount === 0 && sources.length > 1) {
        originLabel = 'Origens mistas';
    } else if (pendingCount > 0 && confirmed.length > 0) {
        originLabel = 'Origem parcial';
    }
    const confirmationLabel =
        pendingCount === 0 ? 'Confirmada' : confirmed.length === 0 ? 'Pendente' : 'Parcial';
    const paid = paidAmount(expense, financeLine, cardAccount);
    const total = expenseAmount(expense);
    const financeLabel = paid <= 0 ? 'A pagar' : paid + 0.009 >= total ? 'Pago' : 'Parcialmente pago';
    return {
        originLabel,
        confirmationLabel,
        pending: pendingCount > 0,
        paid,
        financeLabel
    };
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