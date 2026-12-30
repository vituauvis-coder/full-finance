import {
    accumulationFigures,
    buildMonthlyPlanRows,
    contributionMonthKeys,
    expenseLaunchView,
    fundingFigures,
    paidAmount
} from '@motor/viagens/trip-budget-flow.js';
import { forecast } from '@motor/viagens/trip-reserve-pace-engine.js';
import { paymentBreakdown, sumCofrinhoSpent } from '@motor/viagens/trip-expense-payment.js';
import {
    financeAportesAsDeposits,
    hasFinanceCofrinhoLines,
    tripCofrinhoTotalsFromFinance
} from '@motor/viagens/trip-cofrinho-finance.js';
import { budgets, expensesSpent, tripExpensesTotal } from '@motor/viagens/trips-engine.js';
import { monthAndYear } from '@motor/viagens/calendar-format.js';
import type { TripDraft } from '../ViagemFicha';
import type { TripFinanceMovementLine, TripPayload } from '../../types';

export type PiggyDeposit = {
    id: string;
    amount: number;
    recordedOn?: string;
    monthKey?: string;
    note?: string;
    authorName?: string;
};

export type OrcamentoCategoryId =
    | 'hospedagem'
    | 'comida'
    | 'transporte'
    | 'voos'
    | 'passeios'
    | 'extras'
    | 'documentos';

/** Ícones Material Symbols — clique na categoria customizada para alternar. */
export const ORCAMENTO_CUSTOM_ICON_CYCLE = [
    'flight_takeoff',
    'flight',
    'connecting_airports',
    'directions_car',
    'directions_bus',
    'train',
    'directions_boat',
    'local_taxi',
    'hiking',
    'restaurant',
    'shopping_bag',
    'folder'
] as const;

export const ORCAMENTO_CATEGORY_COLOR_KEYS = ['turquesa', 'oceano', 'coral', 'ouro', 'tinta'] as const;
export type OrcamentoCategoryColorKey = (typeof ORCAMENTO_CATEGORY_COLOR_KEYS)[number];

export function orcamentoCategoryColorCss(key: OrcamentoCategoryColorKey | string | undefined | null): string {
    const map: Record<OrcamentoCategoryColorKey, string> = {
        turquesa: 'var(--v-turquesa)',
        oceano: 'var(--v-oceano, #2aa8a0)',
        coral: 'var(--v-coral)',
        ouro: 'var(--v-ouro)',
        tinta: 'var(--v-legenda, var(--v-tinta))'
    };
    if (key && map[key as OrcamentoCategoryColorKey]) return map[key as OrcamentoCategoryColorKey];
    return map.turquesa;
}

export function readBudgetCategoryAppearance(
    payload?: TripPayload | null
): Record<string, { icon?: string; color?: string }> {
    const raw = payload?.budgetCategoryAppearance ?? payload?.budget_category_appearance;
    if (!raw || typeof raw !== 'object') return {};
    const out: Record<string, { icon?: string; color?: string }> = {};
    for (const [key, val] of Object.entries(raw)) {
        if (!key || !val || typeof val !== 'object') continue;
        const icon = (val as { icon?: string }).icon?.trim();
        const color = (val as { color?: string }).color?.trim();
        if (!icon && !color) continue;
        out[key] = {
            ...(icon ? { icon } : {}),
            ...(color ? { color } : {})
        };
    }
    return out;
}

export function defaultOrcamentoCategoryColor(): OrcamentoCategoryColorKey {
    return 'turquesa';
}

export function orcamentoCategoryColor(
    payload: TripPayload | undefined | null,
    categoryId: string
): OrcamentoCategoryColorKey {
    const appearance = readBudgetCategoryAppearance(payload)[categoryId];
    const custom = payload?.budgetCustomCategories ?? payload?.budget_custom_categories ?? [];
    const hit = custom.find((c) => c.id === categoryId);
    const fromCustom = (hit as { color?: string } | undefined)?.color?.trim();
    const raw = appearance?.color?.trim() || fromCustom;
    if (raw && (ORCAMENTO_CATEGORY_COLOR_KEYS as readonly string[]).includes(raw)) {
        return raw as OrcamentoCategoryColorKey;
    }
    return defaultOrcamentoCategoryColor();
}

export function readBudgetCategoryLabels(payload?: TripPayload | null): Record<string, string> {
    const raw = payload?.budgetCategoryLabels ?? payload?.budget_category_labels;
    if (!raw || typeof raw !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [key, val] of Object.entries(raw)) {
        const label = String(val ?? '').trim();
        if (key && label) out[key] = label;
    }
    return out;
}

export function readBudgetHiddenCategories(payload?: TripPayload | null): string[] {
    const raw = payload?.budgetHiddenCategories ?? payload?.budget_hidden_categories;
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const id of raw) {
        const key = String(id ?? '').trim();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        out.push(key);
    }
    return out;
}

export function visibleBuiltinOrcamentoCategories(payload?: TripPayload | null) {
    const hidden = new Set(readBudgetHiddenCategories(payload));
    return ORCAMENTO_CATEGORIES.filter((c) => !hidden.has(c.id));
}

export function defaultOrcamentoCategoryLabel(id: string): string {
    return ORCAMENTO_CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export function orcamentoCategoryLabel(
    payload: TripPayload | undefined | null,
    id: string,
    fallback?: string
): string {
    const custom = payload?.budgetCustomCategories ?? payload?.budget_custom_categories ?? [];
    const customHit = custom.find((c) => c.id === id);
    if (customHit?.label?.trim()) return customHit.label.trim();
    const overrides = readBudgetCategoryLabels(payload);
    const hit = overrides[id]?.trim();
    if (hit) return hit;
    return fallback ?? defaultOrcamentoCategoryLabel(id);
}

export function isBuiltinOrcamentoCategory(id: string): boolean {
    return ORCAMENTO_CATEGORIES.some((c) => c.id === id);
}

export function builtinOrcamentoCategoryIcon(id: string): string | null {
    return ORCAMENTO_CATEGORIES.find((c) => c.id === id)?.icon ?? null;
}

function inferCustomCategoryIcon(cat: { id: string; label?: string | null }): string {
    const hay = `${cat.id} ${cat.label ?? ''}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '');
    if (/\bvoo|aviao|aereo|flight|airline|passagem|milhas|emiss/.test(hay)) return 'flight_takeoff';
    if (/\btrem|bala|rail|metro|subway|train/.test(hay)) return 'train';
    if (/\bonibus|bus\b/.test(hay)) return 'directions_bus';
    if (/\bbarco|ferry|boat|cruise/.test(hay)) return 'directions_boat';
    return 'folder';
}

export function orcamentoCategoryIcon(
    payload: TripPayload | undefined | null,
    categoryId: string
): string {
    const appearance = readBudgetCategoryAppearance(payload)[categoryId];
    if (appearance?.icon?.trim()) return appearance.icon.trim();
    const builtin = builtinOrcamentoCategoryIcon(categoryId);
    if (builtin) return builtin;
    const custom = payload?.budgetCustomCategories ?? payload?.budget_custom_categories ?? [];
    const hit = custom.find((c) => c.id === categoryId);
    if (!hit) return inferCustomCategoryIcon({ id: categoryId, label: categoryId });
    const explicit = (hit as { icon?: string }).icon?.trim();
    if (explicit) return explicit;
    return inferCustomCategoryIcon(hit);
}

export function nextCustomCategoryIcon(current: string): string {
    const list = ORCAMENTO_CUSTOM_ICON_CYCLE;
    const idx = list.indexOf(current as (typeof list)[number]);
    const next = idx >= 0 ? (idx + 1) % list.length : 0;
    return list[next] ?? 'folder';
}

export const ORCAMENTO_CATEGORIES: {
    id: OrcamentoCategoryId;
    label: string;
    icon: string;
}[] = [
    { id: 'hospedagem', label: 'Hospedagem', icon: 'apartment' },
    { id: 'comida', label: 'Comida', icon: 'restaurant' },
    { id: 'transporte', label: 'Transportes', icon: 'directions_car' },
    { id: 'voos', label: 'Voos', icon: 'flight_takeoff' },
    { id: 'passeios', label: 'Passeios', icon: 'local_activity' },
    { id: 'extras', label: 'Extras', icon: 'shopping_bag' },
    { id: 'documentos', label: 'Documentos', icon: 'description' }
];

export function tripGoal(payload: TripPayload): number {
    return Number(payload.tripGoal ?? payload.trip_goal ?? 0) || 0;
}

export function readDeposits(payload: TripPayload): PiggyDeposit[] {
    const raw = payload.piggyDeposits ?? payload.piggy_deposits;
    if (!Array.isArray(raw)) return [];
    return raw
        .map((d) => ({
            id: String(d.id ?? ''),
            amount: Number(d.amount ?? 0) || 0,
            recordedOn: d.recordedOn ?? d.recorded_on,
            monthKey: d.monthKey ?? d.month_key,
            note: d.note
        }))
        .filter((d) => d.id);
}

function legacyPiggy(payload: TripPayload): number {
    return Number(payload.piggyBank ?? payload.piggy_bank ?? 0) || 0;
}

export function cofrinhoSalvo(payload: TripPayload): number {
    const deposits = readDeposits(payload);
    if (deposits.length) return deposits.reduce((p, d) => p + Math.max(d.amount, 0), 0);
    return legacyPiggy(payload);
}

export function depositsForForecast(payload: TripPayload): PiggyDeposit[] {
    const deposits = readDeposits(payload);
    const saved = cofrinhoSalvo(payload);
    if (deposits.length) return deposits;
    if (saved <= 0) return [];
    return [
        {
            id: 'legacy-piggy',
            amount: saved,
            recordedOn: new Date().toISOString().slice(0, 10)
        }
    ];
}

export function monthShortPt(monthKey: string): string {
    const parts = monthKey.split('-');
    if (parts.length < 2) return monthKey;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
    return d
        .toLocaleDateString('pt-BR', { month: 'short', timeZone: 'America/Sao_Paulo' })
        .replace(/\./g, '')
        .replace(/^\w/, (c) => c.toUpperCase());
}

export function depositsByMonthKey(deposits: PiggyDeposit[]): Record<string, number> {
    const out: Record<string, number> = {};
    for (const d of deposits) {
        const key = d.monthKey ?? (d.recordedOn?.trim().slice(0, 7) || '');
        if (!key) continue;
        out[key] = (out[key] ?? 0) + Math.max(0, Number(d.amount) || 0);
    }
    return out;
}

export function currentMonthDepositTotal(deposits: PiggyDeposit[], currentMonthKey: string): number {
    return deposits
        .filter((d) => {
            const key =
                d.monthKey ??
                (d.recordedOn?.trim().slice(0, 7) || null);
            return key === currentMonthKey;
        })
        .reduce((p, d) => p + Math.max(d.amount, 0), 0);
}

function capAmount(draft: TripDraft, id: string): number {
    const raw = draft.budgetCaps?.[id];
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : 0;
}

export function sumBudgetCaps(draft: TripDraft): number {
    let total = 0;
    for (const def of visibleBuiltinOrcamentoCategories(draft.payload)) {
        total += capAmount(draft, def.id);
    }
    const custom = draft.payload.budgetCustomCategories ?? draft.payload.budget_custom_categories ?? [];
    for (const c of custom) {
        total += capAmount(draft, c.id);
    }
    return total;
}

function roundMoney(n: number): number {
    return Math.round(n * 100) / 100;
}

/** Meta usa o maior valor entre teto e comprometido em cada categoria com teto. */
export function accumulationBudgetFromCaps(rows: { cap: number; used: number }[]): number {
    let total = 0;
    for (const row of rows) {
        if (!(row.cap > 0)) continue;
        total += Math.max(row.cap, Math.max(0, Number(row.used) || 0));
    }
    return roundMoney(total);
}

function categoryCapUsedRows(draft: TripDraft): { cap: number; used: number }[] {
    const tripRef = { payload: draft.payload, budgetCaps: draft.budgetCaps };
    const rows: { cap: number; used: number }[] = [];
    for (const def of visibleBuiltinOrcamentoCategories(draft.payload)) {
        rows.push({
            cap: capAmount(draft, def.id),
            used: expensesSpent(tripRef, { category: def.id })
        });
    }
    const custom = draft.payload.budgetCustomCategories ?? draft.payload.budget_custom_categories ?? [];
    for (const c of custom) {
        rows.push({
            cap: capAmount(draft, c.id),
            used: expensesSpent(tripRef, { customCategoryId: c.id })
        });
    }
    return rows;
}

export function sumAccumulationBudget(draft: TripDraft): number {
    return accumulationBudgetFromCaps(categoryCapUsedRows(draft));
}

export type TripCofrinhoMeta = {
    aportes: number;
    gastosCofrinho: number;
    rendimento: number;
    remaining: number;
};

export type TripCardCycleAccount = {
    id?: string | null;
    closeDay?: number | null;
    dueDay?: number | null;
    closingDay?: number | null;
    dueDate?: number | null;
};

export type OrcamentoSnapshotOptions = {
    /** Linhas unificadas do Dinheiro (`listTripFinanceMovements`). */
    financeMovements?: TripFinanceMovementLine[];
    /** Saldo do cofrinho-viagem (aportes + rendimento − gastos). */
    cofrinhoMeta?: TripCofrinhoMeta | null;
    /** Cartões já carregados no orçamento (fechamento e vencimento). */
    cardAccounts?: TripCardCycleAccount[];
};

function cardCycleKnown(account: TripCardCycleAccount | null | undefined): boolean {
    if (!account) return false;
    const closeDay = account.closeDay ?? account.closingDay;
    const dueDay = account.dueDay ?? account.dueDate;
    return closeDay != null && dueDay != null;
}

export function resolveTripExpenseCard(
    expense: { accountId?: string | null; account_id?: string | null },
    financeLine: TripFinanceMovementLine | null | undefined,
    cardAccounts?: TripCardCycleAccount[] | null
): TripCardCycleAccount | null {
    const fromLine = financeLine?.account;
    if (cardCycleKnown(fromLine)) return fromLine ?? null;
    const id = String(expense?.accountId ?? expense?.account_id ?? '').trim();
    if (id && cardAccounts?.length) {
        const loaded = cardAccounts.find((account) => String(account.id) === id) ?? null;
        if (loaded) return loaded;
    }
    return fromLine ?? null;
}

function paidToPayForTripExpenses(
    expenses: TripPayload['expenses'],
    financeByTripExpense: Map<string, TripFinanceMovementLine>,
    cardAccounts?: TripCardCycleAccount[] | null
): { paid: number; toPay: number } {
    let paid = 0;
    let used = 0;
    for (const expense of expenses ?? []) {
        const amount = Math.max(0, Number(expense.amount ?? 0) || 0);
        used += amount;
        const line = financeByTripExpense.get(String(expense.id)) ?? null;
        paid += paidAmount(expense, line, resolveTripExpenseCard(expense, line, cardAccounts));
    }
    paid = Math.round(paid * 100) / 100;
    return { paid, toPay: Math.round(Math.max(0, used - paid) * 100) / 100 };
}

function mergedDepositsForSnapshot(
    payload: TripPayload,
    financeMovements: TripFinanceMovementLine[] | undefined
): PiggyDeposit[] {
    const fromFinance = financeAportesAsDeposits(financeMovements ?? []);
    if (fromFinance.length > 0) return fromFinance;
    return depositsForForecast(payload);
}

export function buildOrcamentoSnapshot(
    draft: TripDraft,
    now = new Date(),
    opts: OrcamentoSnapshotOptions = {}
) {
    const goal = tripGoal(draft.payload);
    const totalCaps = sumBudgetCaps(draft);
    const accumulationBudget = sumAccumulationBudget(draft);
    const goalFromCaps = goal <= 0 && totalCaps > 0;
    const financeLines = opts.financeMovements ?? [];
    const financeCofrinho = hasFinanceCofrinhoLines(financeLines)
        ? tripCofrinhoTotalsFromFinance(financeLines)
        : null;

    const deposits = mergedDepositsForSnapshot(draft.payload, financeLines);
    const saved = financeCofrinho ? financeCofrinho.aportes : cofrinhoSalvo(draft.payload);
    const tripRef = { payload: draft.payload, budgetCaps: draft.budgetCaps };
    const spentTotal = tripExpensesTotal(tripRef);
    const expensePay = paymentBreakdown(tripRef);
    const meta = opts.cofrinhoMeta;
    const cofrinhoUsed = financeCofrinho
        ? (meta?.gastosCofrinho ?? financeCofrinho.gastosCofrinho)
        : sumCofrinhoSpent(draft.payload.expenses ?? []);
    const cofrinhoRemaining = financeCofrinho
        ? (meta?.remaining ?? financeCofrinho.remaining)
        : Math.max(0, saved - cofrinhoUsed);
    const cofrinhoRendimento = meta?.rendimento ?? 0;
    const cofrinhoAportesTotal =
        financeCofrinho && (meta?.aportes != null || financeCofrinho.aportes > 0)
            ? Math.round(((meta?.aportes ?? financeCofrinho.aportes) + cofrinhoRendimento) * 100) / 100
            : saved;
    const cofrinhoTowardGoal = Math.max(0, cofrinhoRemaining + cofrinhoUsed);

    const financeByTripExpense = new Map(
        financeLines
            .filter((line) => line.tripExpenseId)
            .map((line) => [String(line.tripExpenseId), line])
    );
    const tripExpenses = draft.payload.expenses ?? [];
    const cardAccounts = opts.cardAccounts ?? [];
    const cardAccountFor = (expense: (typeof tripExpenses)[number]) =>
        resolveTripExpenseCard(expense, financeByTripExpense.get(String(expense.id)) ?? null, cardAccounts);
    const usadoViagem = financeLines
        .filter((line) => line.ledgerKind === 'gasto_cofrinho' && line.tripExpenseId)
        .reduce((sum, line) => sum + (Number(line.amount) || 0), 0);
    const saldoDisponivel = meta?.remaining ?? cofrinhoRemaining;
    const accumulation = accumulationFigures({
        totalCaps: accumulationBudget,
        expenses: tripExpenses,
        saldoDisponivel,
        usadoViagem,
        cardAccountFor
    });
    const contributionKeys = contributionMonthKeys({
        now,
        startsOn: draft.startsOn,
        deposits
    });
    const monthlyNeed =
        contributionKeys.length > 0 ? accumulation.faltaJuntar / contributionKeys.length : 0;
    const funding = fundingFigures({
        expenses: tripExpenses,
        cardAccountFor,
        retiradaEfetiva: usadoViagem
    });
    const budgetPay = paidToPayForTripExpenses(tripExpenses, financeByTripExpense, cardAccounts);
    const availableToSpend = Math.round(Math.max(0, totalCaps - spentTotal) * 100) / 100;
    const accumulationPct =
        accumulation.meta > 0
            ? Math.min(100, Math.round((accumulation.acumulado / accumulation.meta) * 100))
            : 0;
    const effectiveGoal = accumulation.meta;
    const stillToSave = accumulation.faltaJuntar;
    const spentVsGoalPct =
        totalCaps > 0 ? Math.min(100, Math.round((spentTotal / totalCaps) * 100)) : 0;
    const savedPct =
        effectiveGoal > 0 ? Math.min(100, Math.round((cofrinhoTowardGoal / effectiveGoal) * 100)) : 0;

    const pace = forecast({
        goal: effectiveGoal,
        deposits: deposits.length ? deposits : depositsForForecast(draft.payload),
        startsOn: draft.startsOn,
        now,
        remaining: accumulation.faltaJuntar,
        contributionKeys
    });
    const monthlyPlan = buildMonthlyPlanRows({
        expenses: tripExpenses,
        financeLines,
        depositsByMonth: depositsByMonthKey(deposits),
        contributionMonthKeys: contributionKeys,
        monthlyNeed,
        currentMonthKey: pace.currentMonthKey,
        startsOn: draft.startsOn,
        endsOn: draft.endsOn,
        cardAccountFor
    });

    const categoryRows = visibleBuiltinOrcamentoCategories(draft.payload).map((def) => {
        const cap = capAmount(draft, def.id);
        const used = expensesSpent(tripRef, { category: def.id });
        const pay = paymentBreakdown(tripRef, { category: def.id });
        const categoryExpenseList = (draft.payload.expenses ?? []).filter(
            (e) => !e.customCategoryId && !e.custom_category_id && e.category === def.id
        );
        const { paid, toPay } = paidToPayForTripExpenses(
            categoryExpenseList,
            financeByTripExpense,
            cardAccounts
        );
        const pct = cap > 0 ? Math.round((used / cap) * 100) : 0;
        const label = orcamentoCategoryLabel(draft.payload, def.id, def.label);
        const icon = orcamentoCategoryIcon(draft.payload, def.id);
        const color = orcamentoCategoryColor(draft.payload, def.id);
        return { ...def, label, icon, color, cap, used, pct, pay, paid, toPay };
    });

    const custom = draft.payload.budgetCustomCategories ?? draft.payload.budget_custom_categories ?? [];
    for (const c of custom) {
        const cap = capAmount(draft, c.id);
        const used = expensesSpent(tripRef, { customCategoryId: c.id });
        const pay = paymentBreakdown(tripRef, { customCategoryId: c.id });
        const categoryExpenseList = (draft.payload.expenses ?? []).filter(
            (e) => (e.customCategoryId ?? e.custom_category_id) === c.id
        );
        const { paid, toPay } = paidToPayForTripExpenses(
            categoryExpenseList,
            financeByTripExpense,
            cardAccounts
        );
        const pct = cap > 0 ? Math.round((used / cap) * 100) : 0;
        categoryRows.push({
            id: c.id as OrcamentoCategoryId,
            label: c.label || c.id,
            icon: orcamentoCategoryIcon(draft.payload, c.id),
            color: orcamentoCategoryColor(draft.payload, c.id),
            cap,
            used,
            pct,
            pay,
            paid,
            toPay
        });
    }

    categoryRows.sort((a, b) => b.used - a.used || a.label.localeCompare(b.label, 'pt-BR'));

    const engineRows = budgets({ payload: draft.payload, budgetCaps: draft.budgetCaps });

    return {
        goal,
        totalCaps,
        effectiveGoal,
        goalFromCaps,
        saved,
        cofrinhoUsed,
        cofrinhoRemaining,
        stillToSave,
        accumulation,
        funding,
        paidTotal: budgetPay.paid,
        toPayTotal: budgetPay.toPay,
        availableToSpend,
        accumulationPct,
        monthlyPlan,
        spentTotal,
        expensePay,
        spentVsGoalPct,
        savedPct,
        deposits,
        depositCount: deposits.length,
        pace,
        categoryRows,
        engineRows,
        monthsLeftLabel:
            pace.monthsLeft > 0
                ? `${pace.monthsLeft}${pace.monthsLeft === 1 ? '' : ''}`
                : pace.tripMonthKey
                  ? '0'
                  : '—',
        tripMonthLabel: pace.tripMonthKey ? monthAndYear(pace.tripMonthKey) : '',
        monthlyNeed,
        contributionMonthKeys: contributionKeys,
        currentMonthTotal: currentMonthDepositTotal(deposits, pace.currentMonthKey),
        cofrinhoRendimento,
        cofrinhoAportesTotal
    };
}

export { expenseLaunchView };

export function patchDeposits(
    draft: TripDraft,
    next: PiggyDeposit[]
): TripDraft {
    const sum = next.reduce((p, d) => p + Math.max(d.amount, 0), 0);
    return {
        ...draft,
        payload: {
            ...draft.payload,
            piggyDeposits: next,
            piggy_deposits: next,
            piggyBank: sum,
            piggy_bank: sum
        }
    };
}