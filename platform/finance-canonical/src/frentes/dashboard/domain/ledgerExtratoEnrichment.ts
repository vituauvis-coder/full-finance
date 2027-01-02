import { getInstallmentDueDates } from '@motor/dinheiro/credit-installments.js';
import { normalizeSplitScope, pendingSplitLedgerShareAmount } from '@motor/dinheiro/split-net.js';
import { buildPendingCashOutItems } from '@legacy/js/features/finance/pending-cash-outs.js';
import { isCreditCardType } from '../../../lib/accounts';
import {
    expenseCashOutPeriodKey,
    expenseDueInListPeriod,
    expenseRowAppearsPaid,
    expenseRowCanConfirmCashOut,
    expenseSettledInCashAccount,
    type ExpenseListPeriod
} from '../../../lib/expenseRowCashOut';
import { isPeriodConfirmedForDebit, parseCashOutConfirmedPeriods } from '../../../lib/financePreferences';
import { movementDate } from '../../../lib/period';
import type { Account, ExpenseSplitRequest, Movement, SplitBundle, UserProfile } from '../../../lib/types/finance';
import type { PendingCashOutItem } from '../types/pendingCashOut';
import type { DayDetailItem } from '../types/cashHeatmap';
import { isPayrollLoanEstornoGain } from '../../dinheiro/domain/gainEstorno';
import { gainCountsAsIncome } from '../../dinheiro/domain/gainIncome';
import { resolveLedgerVisualBucket } from './ledgerItemVisual';
import { buildMonthCarryLedgerItem, type LedgerItem } from './monthLedger';
import { walletMonthFlowCarryBeforeCivilMonth } from './walletMonthFlowSaldo';
import { payrollLoanExpenseSettledWithEstorno } from './payrollLoanCashSettlement';
import {
    collectCardInvoiceCashOutPlans,
    ledgerInvoiceCardIdFromItemId
} from './ledgerInvoiceCashOut';
import type { FinanceData } from '../../../lib/types/finance';

export type LedgerCashOutConfirm = {
    expenseId: string;
    periodKey: string;
    /** Fatura agregada: confirma todas as parcelas do cartão no mês. */
    batch?: { expenseId: string; periodKey: string }[];
};

export type LedgerCashOutPaySlot = 'todo' | 'done' | 'none';

export type EnrichedLedgerItem = LedgerItem & {
    cashOutConfirm?: LedgerCashOutConfirm;
    estornoExpectativa?: boolean;
    cashOutPaySlot?: LedgerCashOutPaySlot;
};

type GainWithSynthetic = Movement & { __syntheticExpectedSplit?: boolean; __splitRequestId?: string };

function bareId(itemId: string): string {
    return itemId.includes(':') ? itemId.split(':').slice(1).join(':') : itemId;
}

function expenseFromLedgerId(itemId: string, expenses: Movement[]): Movement | undefined {
    const bare = bareId(itemId);
    if (!bare.startsWith('exp-')) return undefined;
    const id = bare.slice(4);
    return expenses.find((e) => String(e.id) === id);
}

function gainFromLedgerId(itemId: string, gains: Movement[]): Movement | undefined {
    const bare = bareId(itemId);
    if (!bare.startsWith('gain-')) return undefined;
    const id = bare.slice(5);
    return gains.find((g) => String(g.id) === id);
}

/** Dia civil (1–31) para uma chave YYYY-MM-DD ou YYYY-MM no mês filtrado. */
export function ledgerListPeriod(year: number, monthIndex: number, filterDay?: number | null): ExpenseListPeriod {
    if (filterDay != null) {
        return {
            startDate: new Date(year, monthIndex, filterDay, 0, 0, 0, 0),
            endDate: new Date(year, monthIndex, filterDay, 23, 59, 59, 999)
        };
    }
    return {
        startDate: new Date(year, monthIndex, 1, 0, 0, 0, 0),
        endDate: new Date(year, monthIndex + 1, 0, 23, 59, 59, 999)
    };
}

function periodKeyInMonth(periodKey: string, year: number, monthIndex: number): boolean {
    const s = String(periodKey ?? '').trim();
    const m = s.match(/^(\d{4})-(\d{1,2})/);
    if (!m) return false;
    return Number(m[1]) === year && Number(m[2]) - 1 === monthIndex;
}

function ledgerDayFromPeriodKey(
    periodKey: string,
    year: number,
    monthIndex: number,
    expense?: Movement
): number | null {
    const dayMatch = String(periodKey).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dayMatch) {
        const y = Number(dayMatch[1]);
        const m = Number(dayMatch[2]) - 1;
        const d = Number(dayMatch[3]);
        if (y === year && m === monthIndex) return d;
        return null;
    }
    const monthMatch = String(periodKey).match(/^(\d{4})-(\d{1,2})$/);
    if (monthMatch) {
        const y = Number(monthMatch[1]);
        const m = Number(monthMatch[2]) - 1;
        if (y !== year || m !== monthIndex) return null;
        if (expense) {
            const dt = movementDate(expense);
            if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === year && dt.getMonth() === monthIndex) {
                return dt.getDate();
            }
        }
        return 1;
    }
    return null;
}

function shouldShowGainInLedger(g: Movement): boolean {
    return gainCountsAsIncome(g) || isPayrollLoanEstornoGain(g);
}

function isPendingSplitRequest(s: ExpenseSplitRequest): boolean {
    return String(s.status ?? '').toUpperCase() === 'PENDING';
}

function dayInViewedMonth(d: Date, year: number, monthIndex: number): number | null {
    if (Number.isNaN(d.getTime())) return null;
    if (d.getFullYear() !== year || d.getMonth() !== monthIndex) return null;
    return d.getDate();
}

function rateioLedgerDay(
    s: ExpenseSplitRequest,
    expenses: Movement[],
    accounts: Account[],
    year: number,
    monthIndex: number
): number | null {
    const src =
        s.sourceExpense ??
        (s.sourceExpenseId ? expenses.find((e) => String(e.id) === String(s.sourceExpenseId)) : undefined);
    if (!src) return null;
    const purchase = movementDate(src);
    const purchaseDay = dayInViewedMonth(purchase, year, monthIndex);
    // O pedido entra no mês em que foi feito, mesmo se a fatura dessa compra só vence no mês seguinte.
    if (purchaseDay != null) return purchaseDay;
    const requestedAt = s.createdAt ? new Date(s.createdAt) : null;
    const requestedDay = requestedAt ? dayInViewedMonth(requestedAt, year, monthIndex) : null;
    if (requestedDay != null) return requestedDay;

    const n = Math.max(
        1,
        parseInt(String(s.sourceInstallmentCount ?? src.installmentCount ?? '1'), 10) || 1
    );
    if (normalizeSplitScope(s.splitScope) !== 'FULL_EXPENSE' || n < 2) return null;
    const acc = src.accountId ? accounts.find((a) => String(a.id) === String(src.accountId)) : undefined;
    if (!acc || !isCreditCardType(acc.type)) return null;
    const dues = getInstallmentDueDates(
        purchase,
        n,
        acc.closeDay ?? acc.closingDay,
        acc.dueDay ?? acc.dueDate
    ) as Date[];
    const hit = dues.find((d) => d.getFullYear() === year && d.getMonth() === monthIndex);
    return hit ? hit.getDate() : null;
}

function appendRateioPendenteItems(
    out: EnrichedLedgerItem[],
    splitBundle: SplitBundle | undefined,
    expenses: Movement[],
    accounts: Account[],
    year: number,
    monthIndex: number,
    filterDay?: number | null
) {
  const accountById = new Map(accounts.map((a) => [String(a.id), a]));
  const seen = new Set<string>();

  const push = (s: ExpenseSplitRequest, direction: 'incoming' | 'outgoing') => {
        if (!isPendingSplitRequest(s)) return;
        const day = rateioLedgerDay(s, expenses, accounts, year, monthIndex);
        if (day == null) return;
        if (filterDay != null && day !== filterDay) return;
        if (seen.has(s.id)) return;
        seen.add(s.id);

        const src =
            s.sourceExpense ??
            (s.sourceExpenseId
                ? expenses.find((e) => String(e.id) === String(s.sourceExpenseId))
                : undefined);
        const desc = String(src?.description ?? 'Despesa').trim() || 'Despesa';
        const who =
            direction === 'incoming'
                ? s.requester?.name || s.requester?.email || 'Quem divide'
                : s.recipient?.name || s.recipient?.email || 'Destinatário';
        const acc = src?.accountId ? accountById.get(String(src.accountId)) : undefined;

        out.push({
            id: `${day}:rateio-${s.id}`,
            day,
            kind: 'rateio',
            title:
                direction === 'incoming'
                    ? `Recebido · ${who} · ${desc}`
                    : `Enviado · ${who} · ${desc}`,
            amount: pendingSplitLedgerShareAmount(s, src),
            bank: acc?.name ?? '—',
            tag: direction === 'incoming' ? 'Compartilhamento · aceitar em Saídas' : 'Compartilhamento · aguardando',
            status: 'Pendente',
            pending: true,
            rateioPendente: true,
            rateioDirection: direction,
            bucket: 'rateio'
        });
    };

    for (const s of splitBundle?.incoming ?? []) push(s, 'incoming');
    for (const s of splitBundle?.outgoing ?? []) push(s, 'outgoing');
}

function extratoExpenseDisplayStatus(exp: Movement, appearsPaidInPeriod: boolean): string {
    if (appearsPaidInPeriod || exp.isPaid === true) return 'Pago';
    if (exp.isPaid === false) return 'Pendente';
    return 'Saída';
}

/**
 * Alinha `pending` / `status` ao extrato web (`LedgerExtratoRow`: coluna de pagamento + rótulos oficiais).
 * Não trata `cashOutPaySlot === 'done'` isolado — exige `expenseRowAppearsPaid` ou `expenseSettledInCashAccount`.
 */
export function applyOfficialLedgerPaymentPresentation(
    item: EnrichedLedgerItem,
    expenses: Movement[],
    gains: Movement[],
    accounts: Account[],
    userProfile: UserProfile | null | undefined,
    year: number,
    monthIndex: number,
    filterDay: number | null | undefined,
    now: Date
): void {
    if (item.ledgerCarryMonth) {
        item.pending = false;
        return;
    }
    if (item.rateioPendente) {
        item.pending = true;
        if (!item.status) item.status = 'Pendente';
        return;
    }
    if (item.estornoExpectativa) {
        item.pending = true;
        return;
    }

    const listPeriod = ledgerListPeriod(year, monthIndex, filterDay);
    const accountById = new Map(accounts.map((a) => [String(a.id), a]));
    const slot = item.cashOutPaySlot ?? 'none';

    if (item.kind === 'gain') {
        const g = gainFromLedgerId(item.id, gains);
        const pending = g?.isPaid === false;
        item.pending = pending;
        item.status = pending ? 'Pendente' : 'Recebido';
        return;
    }

    if (item.kind === 'invoice') {
        if (slot === 'todo') {
            item.pending = true;
            item.status = 'Confirmar pagamento';
            return;
        }
        const cardId = ledgerInvoiceCardIdFromItemId(item.id);
        const state =
            cardId != null
                ? collectCardInvoiceCashOutPlans(
                      cardId,
                      year,
                      monthIndex,
                      expenses,
                      accounts,
                      userProfile,
                      now
                  )
                : null;
        if (state?.allSettled || String(item.status ?? '').trim().toLowerCase() === 'pago') {
            item.pending = false;
            item.status = 'Pago';
            item.cashOutConfirm = undefined;
        }
        return;
    }

    if (item.kind !== 'expense') return;

    if (item.paidFromCofrinho) {
        item.pending = false;
        return;
    }

    const exp = expenseFromLedgerId(item.id, expenses);
    if (!exp) return;
    const acc = accountById.get(String(exp.accountId));

    if (slot === 'todo') {
        item.pending = true;
        item.status = 'Confirmar pagamento';
        return;
    }

    const appearsPaid = expenseRowAppearsPaid(exp, acc, userProfile, listPeriod, now, expenses);
    const settled = expenseSettledInCashAccount(exp, acc, userProfile, listPeriod, now);
    const estornoSettled = payrollLoanExpenseSettledWithEstorno(
        exp,
        { userGains: gains },
        year,
        monthIndex,
        item.day
    );

    if (appearsPaid || settled || estornoSettled) {
        item.pending = false;
        item.status = extratoExpenseDisplayStatus(exp, appearsPaid || settled || estornoSettled);
        if (settled || appearsPaid) {
            item.cashOutConfirm = undefined;
        }
        return;
    }

    item.pending = exp.isPaid === false;
    item.status = extratoExpenseDisplayStatus(exp, false);
}

function resolveLedgerCashOutPaySlot(
    item: EnrichedLedgerItem,
    expenses: Movement[],
    gains: Movement[],
    accounts: Account[],
    userProfile: UserProfile | null | undefined,
    year: number,
    monthIndex: number,
    filterDay?: number | null
): LedgerCashOutPaySlot {
    try {
        if (item.ledgerCarryMonth) return 'none';
        const listPeriod = ledgerListPeriod(year, monthIndex, filterDay);
        const now = new Date();
        const accountById = new Map(accounts.map((a) => [String(a.id), a]));

        const settlementCtx = { userGains: gains };

        if (item.cashOutConfirm && item.kind === 'invoice') {
            const cardId = ledgerInvoiceCardIdFromItemId(item.id);
            if (cardId) {
                const state = collectCardInvoiceCashOutPlans(
                    cardId,
                    year,
                    monthIndex,
                    expenses,
                    accounts,
                    userProfile,
                    now
                );
                if (state.allSettled) return 'done';
                if (state.plans.length > 0) return 'todo';
            }
            return 'none';
        }

        if (item.cashOutConfirm && item.kind === 'expense') {
            const exp = expenseFromLedgerId(item.id, expenses);
            if (exp) {
                const acc = accountById.get(String(exp.accountId));
                const confirmed = parseCashOutConfirmedPeriods(exp);
                const pk = item.cashOutConfirm.periodKey;
                if (confirmed.has(pk)) return 'done';
                const due = expenseDueInListPeriod(exp, acc, userProfile, listPeriod, now);
                if (due && isPeriodConfirmedForDebit(confirmed, due)) return 'done';
                if (expenseSettledInCashAccount(exp, acc, userProfile, listPeriod, now)) return 'done';
                if (payrollLoanExpenseSettledWithEstorno(exp, settlementCtx, year, monthIndex, item.day)) {
                    return 'done';
                }
            }
            return 'todo';
        }

        if (item.kind === 'expense') {
            if (item.paidFromCofrinho) return 'none';
            const exp = expenseFromLedgerId(item.id, expenses);
            if (!exp) return 'none';
            const acc = accountById.get(String(exp.accountId));
            if (!acc) return 'none';
            if (expenseSettledInCashAccount(exp, acc, userProfile, listPeriod, now)) return 'done';
            if (payrollLoanExpenseSettledWithEstorno(exp, settlementCtx, year, monthIndex, item.day)) {
                return 'done';
            }
            return 'none';
        }

        if (item.kind === 'invoice') {
            if (String(item.status ?? '').trim().toLowerCase() === 'pago') return 'done';
            const cardId = ledgerInvoiceCardIdFromItemId(item.id);
            if (!cardId) return 'none';
            const state = collectCardInvoiceCashOutPlans(
                cardId,
                year,
                monthIndex,
                expenses,
                accounts,
                userProfile,
                now
            );
            if (state.allSettled) return 'done';
            if (state.plans.length > 0) return 'todo';
            return 'none';
        }
    } catch (err) {
        console.error('resolveLedgerCashOutPaySlot', err);
    }
    return 'none';
}

export function listPendingCashOutForProfile(
    accounts: Account[],
    expenses: Movement[],
    userProfile: UserProfile | null | undefined
): PendingCashOutItem[] {
    return buildPendingCashOutItems(accounts, expenses, userProfile, new Date()) as PendingCashOutItem[];
}

export function enrichLedgerExtratoItemsForYear(params: {
    items: LedgerItem[];
    expenses: Movement[];
    gains: Movement[];
    accounts: Account[];
    userProfile: UserProfile | null | undefined;
    splitBundle?: SplitBundle;
    year: number;
    pendingCashOuts?: PendingCashOutItem[];
    now?: Date;
    financeData?: FinanceData;
}): EnrichedLedgerItem[] {
    const byMonth = new Map<number, LedgerItem[]>();
    for (const it of params.items) {
        const mi = it.monthIndex ?? 0;
        const list = byMonth.get(mi) ?? [];
        list.push(it);
        byMonth.set(mi, list);
    }
    let pendingCashOuts = params.pendingCashOuts;
    if (pendingCashOuts == null) {
        try {
            pendingCashOuts = listPendingCashOutForProfile(
                params.accounts,
                params.expenses,
                params.userProfile
            );
        } catch (err) {
            console.error('listPendingCashOutForProfile year', err);
            pendingCashOuts = [];
        }
    }
    const out: EnrichedLedgerItem[] = [];
    for (let mi = 0; mi < 12; mi++) {
        const chunk = byMonth.get(mi);
        if (!chunk?.length) continue;
        out.push(
            ...enrichLedgerExtratoItems({
                ...params,
                items: chunk,
                monthIndex: mi,
                filterDay: null,
                pendingCashOuts
            })
        );
    }
    out.sort((a, b) => {
        const am = a.monthIndex ?? 0;
        const bm = b.monthIndex ?? 0;
        if (am !== bm) return bm - am;
        if (a.day !== b.day) return b.day - a.day;
        return b.amount - a.amount;
    });
    return out;
}

export function enrichLedgerExtratoItems(params: {
    items: LedgerItem[];
    expenses: Movement[];
    gains: Movement[];
    accounts: Account[];
    userProfile: UserProfile | null | undefined;
    splitBundle?: SplitBundle;
    year: number;
    monthIndex: number;
    filterDay?: number | null;
    /** Evita recomputar `listPendingCashOutForProfile` na mesma request. */
    pendingCashOuts?: PendingCashOutItem[];
    /** Paridade com `buildFinanceStatementLedgerPresentation` / relógio civil da leitura. */
    now?: Date;
    /** Bundle completo; senão monta com `expenseSplitRequests` do splitBundle. */
    financeData?: FinanceData;
    /** Carry já arredondado canonicamente — evita segundo cálculo divergente. */
    carryAmount?: number;
}): EnrichedLedgerItem[] {
    try {
        return enrichLedgerExtratoItemsCore(params);
    } catch (err) {
        console.error('enrichLedgerExtratoItems', err);
        return params.items.map((it) => ({ ...it, cashOutPaySlot: 'none' as const }));
    }
}

function enrichLedgerExtratoItemsCore(params: {
    items: LedgerItem[];
    expenses: Movement[];
    gains: Movement[];
    accounts: Account[];
    userProfile: UserProfile | null | undefined;
    splitBundle?: SplitBundle;
    year: number;
    monthIndex: number;
    filterDay?: number | null;
    pendingCashOuts?: PendingCashOutItem[];
    now?: Date;
    financeData?: FinanceData;
    carryAmount?: number;
}): EnrichedLedgerItem[] {
    const { expenses, gains, accounts, userProfile, splitBundle, year, monthIndex, filterDay } = params;
    const now = params.now ?? new Date();
    const accountById = new Map(accounts.map((a) => [String(a.id), a]));
    const expenseById = new Map(expenses.map((e) => [String(e.id), e]));
    let pending: PendingCashOutItem[] = params.pendingCashOuts ?? [];
    if (params.pendingCashOuts == null) {
        try {
            pending = listPendingCashOutForProfile(accounts, expenses, userProfile);
        } catch (err) {
            console.error('listPendingCashOutForProfile', err);
        }
    }

    const pendingInMonth = pending.filter((p) => periodKeyInMonth(p.periodKey, year, monthIndex));
    const pendingByExpenseId = new Map<string, PendingCashOutItem[]>();
    for (const p of pendingInMonth) {
        const id = String(p.expenseId);
        const list = pendingByExpenseId.get(id) ?? [];
        list.push(p);
        pendingByExpenseId.set(id, list);
    }

    const filteredBase = params.items.filter((item) => {
        if (item.cardInvoicePayment) return false;
        if (item.ledgerCarryMonth) return true;
        if (item.kind !== 'gain') return true;
        const g = gainFromLedgerId(item.id, gains);
        if (!g) return true;
        return shouldShowGainInLedger(g);
    });

    const out: EnrichedLedgerItem[] = filteredBase.map((it) => ({ ...it }));

    const financeData: FinanceData =
        params.financeData ??
        ({
            userExpenses: expenses,
            userGains: gains,
            userAccounts: accounts,
            userProfile,
            expenseSplitRequests: splitBundle ?? { outgoing: [], incoming: [] }
        } as FinanceData);
    const carry =
        params.carryAmount != null
            ? params.carryAmount
            : walletMonthFlowCarryBeforeCivilMonth(financeData, year, monthIndex, undefined, now);
    const carryItem = buildMonthCarryLedgerItem(carry, year, monthIndex);
    if (carryItem) {
        out.push({ ...carryItem, bucket: resolveLedgerVisualBucket(carryItem, expenses, gains, accounts) });
    }

    const attached = new Set<string>();

    for (const item of out) {
        if (item.ledgerCarryMonth) continue;
        if (item.kind !== 'expense' && item.kind !== 'invoice') continue;
        const exp =
            item.kind === 'expense' ? expenseFromLedgerId(item.id, expenses) : undefined;
        if (item.kind === 'expense' && !exp) continue;
        if (filterDay != null && item.day !== filterDay) continue;

        const matchPending = (p: PendingCashOutItem, expPending: Movement) => {
            const dueDay = ledgerDayFromPeriodKey(p.periodKey, year, monthIndex, expPending);
            if (dueDay == null) return null;
            if (filterDay != null && dueDay !== filterDay) return null;
            return dueDay;
        };

        if (item.kind === 'expense') {
            const plist = pendingByExpenseId.get(String(exp!.id)) ?? [];
            for (const p of plist) {
                const expPending = expenseById.get(String(p.expenseId));
                if (!expPending) continue;
                const confirmed = parseCashOutConfirmedPeriods(expPending);
                if (confirmed.has(p.periodKey)) continue;
                if (matchPending(p, expPending) == null) continue;
                item.cashOutConfirm = { expenseId: p.expenseId, periodKey: p.periodKey };
                item.pending = true;
                item.status = 'Confirmar pagamento';
                attached.add(`${p.expenseId}:${p.periodKey}`);
                break;
            }
        } else if (item.kind === 'invoice') {
            const cardId = ledgerInvoiceCardIdFromItemId(item.id);
            if (!cardId) continue;
            const state = collectCardInvoiceCashOutPlans(
                cardId,
                year,
                monthIndex,
                expenses,
                accounts,
                userProfile,
                now
            );
            if (state.plans.length === 0) continue;
            const head = state.plans[0]!;
            item.cashOutConfirm = {
                expenseId: head.expenseId,
                periodKey: head.periodKey,
                batch: state.plans
            };
            item.pending = true;
            item.status = 'Confirmar pagamento';
            for (const p of state.plans) {
                attached.add(`${p.expenseId}:${p.periodKey}`);
            }
        }
    }

    for (const p of pendingInMonth) {
        const key = `${p.expenseId}:${p.periodKey}`;
        if (attached.has(key)) continue;
        const exp = expenseById.get(String(p.expenseId));
        if (!exp) continue;

        const day = ledgerDayFromPeriodKey(p.periodKey, year, monthIndex, exp);
        if (day == null) continue;
        if (filterDay != null && day !== filterDay) continue;

        const draft: DayDetailItem = {
            id: `exp-${exp.id}`,
            kind: 'expense',
            title: p.title,
            amount: p.amount,
            bank: accountById.get(String(exp.accountId))?.name ?? '—',
            tag: p.detail,
            status: 'Confirmar pagamento',
            pending: true
        };
        const bucket = resolveLedgerVisualBucket(draft, expenses, gains, accounts);

        out.push({
            ...draft,
            id: `${day}:cashout-${key}`,
            day,
            bucket,
            cashOutConfirm: { expenseId: p.expenseId, periodKey: p.periodKey }
        });
        attached.add(key);
    }

    const listPeriod = ledgerListPeriod(year, monthIndex, filterDay);
    for (const item of out) {
        if (item.ledgerCarryMonth) continue;
        if (item.cashOutConfirm) continue;
        if (item.kind !== 'expense') continue;
        if (filterDay != null && item.day !== filterDay) continue;
        const exp = expenseFromLedgerId(item.id, expenses);
        if (!exp) continue;
        const acc = accountById.get(String(exp.accountId));
        if (!acc || isCreditCardType(acc.type)) continue;
        try {
            if (expenseSettledInCashAccount(exp, acc, userProfile, listPeriod, now)) continue;
            if (payrollLoanExpenseSettledWithEstorno(exp, { userGains: gains }, year, monthIndex, item.day)) {
                continue;
            }
            if (!expenseRowCanConfirmCashOut(exp, acc, userProfile, listPeriod, now)) continue;
            item.cashOutConfirm = {
                expenseId: String(exp.id),
                periodKey: expenseCashOutPeriodKey(exp, acc, userProfile, listPeriod, now)
            };
            item.pending = true;
            item.status = 'Confirmar pagamento';
            attached.add(`${item.cashOutConfirm.expenseId}:${item.cashOutConfirm.periodKey}`);
        } catch (err) {
            console.error('cashOutConfirm attach', item.id, err);
        }
    }

    appendRateioPendenteItems(out, splitBundle, expenses, accounts, year, monthIndex, filterDay);

    for (const item of out) {
        if (item.kind !== 'invoice') continue;
        const cardId = ledgerInvoiceCardIdFromItemId(item.id);
        if (!cardId) continue;
        const state = collectCardInvoiceCashOutPlans(
            cardId,
            year,
            monthIndex,
            expenses,
            accounts,
            userProfile,
            now
        );
        if (!state.allSettled) continue;
        item.pending = false;
        item.status = 'Pago';
        item.cashOutConfirm = undefined;
    }

    for (const item of out) {
        item.cashOutPaySlot = resolveLedgerCashOutPaySlot(
            item,
            expenses,
            gains,
            accounts,
            userProfile,
            year,
            monthIndex,
            filterDay
        );
    }

    for (const item of out) {
        applyOfficialLedgerPaymentPresentation(
            item,
            expenses,
            gains,
            accounts,
            userProfile,
            year,
            monthIndex,
            filterDay,
            now
        );
    }

    if (filterDay != null) {
        out.sort((a, b) => b.amount - a.amount);
    } else {
        out.sort((a, b) => b.day - a.day || b.amount - a.amount);
    }

    return out;
}