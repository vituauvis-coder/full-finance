import { useEffect, useMemo, useRef, useState, type FocusEvent } from 'react';
import { fetchFinanceData } from '../../../dinheiro/api/finance';
import { createExpense, deleteExpense } from '../../../dinheiro/api/movements';
import { EXPENSE_COFRINHO_CATEGORY } from '../../../dinheiro/domain/cofrinhoConstants';
import { isCreditCardType, isPixBankAccountType } from '../../../../lib/accounts';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import type { Trip, TripCofrinhoMeta, TripDestination, TripExpense, TripFinanceMovementLine } from '../../types';
import { formatBRL } from '../../utils/map-utils';
import type { TripDraft } from '../ViagemFicha';
import {
    buildOrcamentoSnapshot,
    resolveTripExpenseCard,
    depositsByMonthKey,
    ORCAMENTO_CATEGORIES,
    defaultOrcamentoCategoryLabel,
    isBuiltinOrcamentoCategory,
    monthShortPt,
    orcamentoCategoryColorCss,
    patchDeposits,
    readDeposits,
    readBudgetCategoryAppearance,
    readBudgetCategoryLabels,
    readBudgetHiddenCategories,
    type OrcamentoCategoryColorKey,
    type PiggyDeposit
} from './orcamento-model';
import { CategoryAppearancePop } from './CategoryAppearancePop';
import { CategoryLedgerPop } from './CategoryLedgerPop';
import { DeleteIcon } from '../../../../components/icons/DeleteIcon';
import { ExpenseRow, type TripCreditAccountOption } from './ExpenseRow';
import { PiggyAportePop } from './PiggyAportePop';
import { installmentShares } from '@motor/viagens/trip-budget-flow.js';
import type { TripCardCycleAccount } from './orcamento-model';
import {
    installmentCount,
    normalizePaymentMethod
} from '@motor/viagens/trip-expense-payment.js';
import { monthAndYear } from '@motor/viagens/calendar-format.js';
import { monthKeyFromDayKey, monthKeysInclusive } from '@motor/viagens/trip-reserve-pace-engine.js';
import { OrcamentoOverview, type OrcamentoPerspective } from './OrcamentoOverview';
import { type FlowRow } from './OrcamentoFlowPanel';
import { PiggyHistoryPop } from './PiggyHistoryPop';
import '../../styles/orcamento-workspace.css';

function sortExpenses(list: TripExpense[]): TripExpense[] {
    return [...list].sort((a, b) => String(b.spentOn ?? '').localeCompare(String(a.spentOn ?? '')));
}

const ORC_LEDGER_PAGE_SIZE = 8;

function roundMoney(value: number): number {
    return Math.round(value * 100) / 100;
}

type CardForExpense = (expense: TripExpense) => TripCardCycleAccount | null;

function monthKeysFromExpenses(
    expenses: TripExpense[],
    fallback: string,
    cardFor: CardForExpense = () => null
): string[] {
    const set = new Set<string>();
    for (const expense of expenses) {
        for (const share of installmentShares(expense, cardFor(expense))) {
            const month = share.dueKey.slice(0, 7);
            if (month.length === 7) set.add(month);
        }
    }
    if (!set.size) set.add(fallback);
    return [...set].sort();
}

function preferredFlowMonthKey(flowMonthKeys: string[], currentMonthKey: string): string {
    if (flowMonthKeys.includes(currentMonthKey)) return currentMonthKey;
    const upcoming = flowMonthKeys.find((key) => key >= currentMonthKey);
    if (upcoming) return upcoming;
    return flowMonthKeys.at(-1) ?? currentMonthKey;
}

function minMonthKey(a: string, b: string): string {
    return a.localeCompare(b) <= 0 ? a : b;
}

function maxMonthKey(a: string, b: string): string {
    return a.localeCompare(b) >= 0 ? a : b;
}

function orcamentoFlowMonthRange(
    expenses: TripExpense[],
    currentMonthKey: string,
    endsOn: string,
    cardFor: CardForExpense = () => null
): string[] {
    const shareMonths = monthKeysFromExpenses(expenses, currentMonthKey, cardFor);
    const firstShare = shareMonths[0] ?? currentMonthKey;
    const lastShare = shareMonths.at(-1) ?? currentMonthKey;
    const tripEnd = monthKeyFromDayKey(endsOn) ?? lastShare;
    const from = minMonthKey(currentMonthKey, firstShare);
    const to = maxMonthKey(tripEnd, lastShare);
    return monthKeysInclusive(from, to);
}

function monthFlowDues(expenses: TripExpense[], monthKey: string, cardFor: CardForExpense = () => null) {
    let rendaDue = 0;
    let outraDue = 0;
    let cofrinhoDue = 0;
    for (const expense of expenses) {
        for (const share of installmentShares(expense, cardFor(expense))) {
            if (!share.dueKey.startsWith(monthKey)) continue;
            if (!share.confirmed) {
                cofrinhoDue += share.amount;
            } else if (share.source === 'renda_mensal') {
                rendaDue += share.amount;
            } else if (share.source === 'outra') {
                outraDue += share.amount;
            } else if (share.source === 'cofrinho') {
                cofrinhoDue += share.amount;
            }
        }
    }
    rendaDue = roundMoney(rendaDue);
    outraDue = roundMoney(outraDue);
    cofrinhoDue = roundMoney(cofrinhoDue);
    return {
        rendaDue,
        outraDue,
        externalDue: roundMoney(rendaDue + outraDue),
        cofrinhoDue
    };
}

function buildOrcamentoFlowRows(
    expenses: TripExpense[],
    snap: ReturnType<typeof buildOrcamentoSnapshot>,
    startsOn: string,
    endsOn: string,
    depositsByMonth: Record<string, number>,
    cardFor: CardForExpense = () => null
): FlowRow[] {
    const contributionSet = new Set(snap.contributionMonthKeys);
    const embarkMonth = monthKeyFromDayKey(startsOn);
    const monthlyNeed = snap.monthlyNeed ?? 0;
    return orcamentoFlowMonthRange(expenses, snap.pace.currentMonthKey, endsOn, cardFor).map((monthKey) => {
        const dues = monthFlowDues(expenses, monthKey, cardFor);
        return {
            monthKey,
            label: monthAndYear(monthKey) || monthShortPt(monthKey),
            embark: embarkMonth === monthKey,
            aporteRealizado: depositsByMonth[monthKey] ?? 0,
            aportePrevisto: contributionSet.has(monthKey) ? monthlyNeed : 0,
            ...dues
        };
    });
}

function tripExpensesForCategory(expenses: TripExpense[], categoryId: string): TripExpense[] {
    if (isBuiltinOrcamentoCategory(categoryId)) {
        return expenses.filter(
            (e) => !e.customCategoryId && !e.custom_category_id && e.category === categoryId
        );
    }
    return expenses.filter((e) => (e.customCategoryId ?? e.custom_category_id) === categoryId);
}

function monthDueForExpenses(
    expenses: TripExpense[],
    monthKey: string,
    cardFor: CardForExpense = () => null
): number {
    let sum = 0;
    for (const expense of expenses) {
        for (const share of installmentShares(expense, cardFor(expense))) {
            if (share.dueKey.startsWith(monthKey)) sum += share.amount;
        }
    }
    return roundMoney(sum);
}

function paymentBreakdownForMonth(
    expenses: TripExpense[],
    monthKey: string,
    cardFor: CardForExpense = () => null
) {
    let pixPaid = 0;
    let cardSingle = 0;
    let cardInstallmentTotal = 0;
    for (const expense of expenses) {
        const method = normalizePaymentMethod(expense.paymentMethod ?? expense.payment_method);
        const installments = installmentCount(expense);
        for (const share of installmentShares(expense, cardFor(expense))) {
            if (!share.dueKey.startsWith(monthKey)) continue;
            if (method === 'pix') pixPaid += share.amount;
            else if (installments >= 2) cardInstallmentTotal += share.amount;
            else cardSingle += share.amount;
        }
    }
    pixPaid = roundMoney(pixPaid);
    cardSingle = roundMoney(cardSingle);
    cardInstallmentTotal = roundMoney(cardInstallmentTotal);
    return {
        total: roundMoney(pixPaid + cardSingle + cardInstallmentTotal),
        pixPaid,
        cardSingle,
        cardInstallmentTotal,
        cardInstallmentMonthly: cardInstallmentTotal
    };
}

function parseCapInput(raw: string): number {
    const norm = raw.trim().replace(/\s/g, '').replace(',', '.');
    if (!norm) return 0;
    const n = Number(norm);
    return Number.isFinite(n) && n >= 0 ? n : 0;
}

type Props = {
    trip: Trip;
    draft: TripDraft;
    onPatch: (fn: (d: TripDraft) => TripDraft) => void;
    /** Dispara save imediato após concluir edição de gasto (sync cartão → Dinheiro). */
    onFlushSave?: () => void | Promise<void>;
    expenseAuthors?: Record<string, { id: string; name: string }>;
    financeMovements?: TripFinanceMovementLine[];
    tripCofrinhoMeta?: TripCofrinhoMeta | null;
    onFinanceRefresh?: () => void | Promise<void>;
};

export function TripOrcamentoPanel({
    trip,
    draft,
    onPatch,
    onFlushSave,
    expenseAuthors,
    financeMovements = [],
    tripCofrinhoMeta = null,
    onFinanceRefresh
}: Props) {
    const [creditAccounts, setCreditAccounts] = useState<TripCreditAccountOption[]>([]);
    const [bankAccounts, setBankAccounts] = useState<{ id: string; name: string }[]>([]);
    const snap = useMemo(
        () =>
            buildOrcamentoSnapshot(draft, new Date(), {
                financeMovements,
                cofrinhoMeta: tripCofrinhoMeta,
                cardAccounts: creditAccounts
            }),
        [draft, financeMovements, tripCofrinhoMeta, creditAccounts]
    );
    const [aporteOpen, setAporteOpen] = useState(false);
    const [historyOpen, setHistoryOpen] = useState(false);
    const [ledgerCategoryId, setLedgerCategoryId] = useState<string | null>(null);
    const [appearanceCategoryId, setAppearanceCategoryId] = useState<string | null>(null);
    const [catPage, setCatPage] = useState(1);
    const [expPage, setExpPage] = useState(1);
    const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
    const [perspective, setPerspective] = useState<OrcamentoPerspective>('total');
    const [monthKey, setMonthKey] = useState<string | null>(null);
    const expenseOrderFrozen = useRef<string[] | null>(null);
    const destinations = draft.payload.destinations ?? [];

    useEffect(() => {
        let cancelled = false;
        void fetchFinanceData()
            .then((data) => {
                if (cancelled) return;
                const accounts = data.userAccounts ?? [];
                setCreditAccounts(
                    accounts
                        .filter((a) => isCreditCardType(a.type))
                        .map((a) => ({
                            id: a.id,
                            name: a.name || 'Cartão',
                            closeDay: a.closeDay ?? a.closingDay ?? null,
                            dueDay: a.dueDay ?? a.dueDate ?? null
                        }))
                );
                setBankAccounts(
                    accounts
                        .filter((a) => isPixBankAccountType(a.type))
                        .map((a) => ({ id: a.id, name: a.name || 'Conta' }))
                );
            })
            .catch(() => {
                if (!cancelled) {
                    setCreditAccounts([]);
                    setBankAccounts([]);
                }
            });
        return () => {
            cancelled = true;
        };
    }, []);

    function freezeExpenseOrder() {
        if (expenseOrderFrozen.current === null) {
            expenseOrderFrozen.current = sortExpenses(draft.payload.expenses ?? []).map((e) => e.id);
        }
    }

    function openExpenseEdit(id: string) {
        const idx = (draft.payload.expenses ?? []).findIndex((e) => e.id === id);
        if (idx >= 0) {
            setExpPage(Math.floor(idx / ORC_LEDGER_PAGE_SIZE) + 1);
        }
        freezeExpenseOrder();
        setEditingExpenseId(id);
    }

    function closeExpenseEdit() {
        setEditingExpenseId(null);
        expenseOrderFrozen.current = null;
        window.setTimeout(() => void onFlushSave?.(), 80);
    }

    function setCap(cat: string, value: number) {
        onPatch((d) => ({
            ...d,
            budgetCaps: { ...(d.budgetCaps ?? {}), [cat]: value }
        }));
    }

    function clearCap(cat: string) {
        onPatch((d) => {
            const next = { ...d.budgetCaps };
            delete next[cat];
            return { ...d, budgetCaps: next };
        });
    }

    function addCustomCategory() {
        const id = `custom_${crypto.randomUUID().slice(0, 8)}`;
        const nextCount = snap.categoryRows.length + 1;
        setCatPage(Math.max(1, Math.ceil(nextCount / ORC_LEDGER_PAGE_SIZE)));
        onPatch((d) => {
            const custom = [...(d.payload.budgetCustomCategories ?? d.payload.budget_custom_categories ?? [])];
            custom.push({ id, label: 'Nova categoria' });
            return {
                ...d,
                payload: {
                    ...d.payload,
                    budgetCustomCategories: custom,
                    budget_custom_categories: custom
                }
            };
        });
    }

    function setCategoryAppearance(
        catId: string,
        patch: { icon: string; color: OrcamentoCategoryColorKey }
    ) {
        onPatch((d) => {
            const appearance = {
                ...readBudgetCategoryAppearance(d.payload),
                [catId]: { icon: patch.icon, color: patch.color }
            };
            let payload: TripDraft['payload'] = {
                ...d.payload,
                budgetCategoryAppearance: appearance,
                budget_category_appearance: appearance
            };
            if (!isBuiltinOrcamentoCategory(catId)) {
                const custom = (payload.budgetCustomCategories ?? payload.budget_custom_categories ?? []).map((c) =>
                    c.id === catId ? { ...c, icon: patch.icon, color: patch.color } : c
                );
                payload = {
                    ...payload,
                    budgetCustomCategories: custom,
                    budget_custom_categories: custom
                };
            }
            return { ...d, payload };
        });
        setAppearanceCategoryId(null);
    }

    function removeBudgetCategory(id: string) {
        const isBuiltin = isBuiltinOrcamentoCategory(id);
        onPatch((d) => {
            let payload = { ...d.payload };
            if (isBuiltin) {
                const hidden = [...readBudgetHiddenCategories(payload)];
                if (!hidden.includes(id)) hidden.push(id);
                const labels = { ...readBudgetCategoryLabels(payload) };
                delete labels[id];
                payload = {
                    ...payload,
                    budgetHiddenCategories: hidden,
                    budget_hidden_categories: hidden,
                    budgetCategoryLabels: labels,
                    budget_category_labels: labels
                };
            } else {
                const custom = (payload.budgetCustomCategories ?? payload.budget_custom_categories ?? []).filter(
                    (c) => c.id !== id
                );
                payload = {
                    ...payload,
                    budgetCustomCategories: custom,
                    budget_custom_categories: custom
                };
            }
            const nextCaps = { ...(d.budgetCaps ?? {}) };
            delete nextCaps[id];
            const expenses = (payload.expenses ?? []).map((ex) => {
                if (ex.customCategoryId === id) {
                    return { ...ex, customCategoryId: null, category: 'extras' };
                }
                if (isBuiltin && !ex.customCategoryId && (ex.category ?? 'extras') === id) {
                    return { ...ex, category: 'extras' };
                }
                return ex;
            });
            return {
                ...d,
                budgetCaps: nextCaps,
                payload: { ...payload, expenses }
            };
        });
        if (ledgerCategoryId === id) setLedgerCategoryId(null);
    }

    function setCategoryLabel(catId: string, label: string) {
        const trimmed = label.trim();
        const defaultLabel = defaultOrcamentoCategoryLabel(catId);
        onPatch((d) => {
            const custom = [
                ...(d.payload.budgetCustomCategories ?? d.payload.budget_custom_categories ?? [])
            ];
            const customIdx = custom.findIndex((c) => c.id === catId);
            if (customIdx >= 0) {
                custom[customIdx] = {
                    ...custom[customIdx],
                    label: trimmed || custom[customIdx].id
                };
                return {
                    ...d,
                    payload: {
                        ...d.payload,
                        budgetCustomCategories: custom,
                        budget_custom_categories: custom
                    }
                };
            }
            const labels = { ...readBudgetCategoryLabels(d.payload) };
            if (!trimmed || trimmed === defaultLabel) delete labels[catId];
            else labels[catId] = trimmed;
            return {
                ...d,
                payload: {
                    ...d.payload,
                    budgetCategoryLabels: labels,
                    budget_category_labels: labels
                }
            };
        });
    }

    const financeAportes = useMemo(
        () => financeMovements.filter((l) => l.ledgerKind === 'aporte'),
        [financeMovements]
    );

    const depositHistory = useMemo((): PiggyDeposit[] => {
        if (financeAportes.length > 0) {
            return financeAportes.map((l) => ({
                id: `finance::${l.id}`,
                amount: l.amount,
                recordedOn: l.date ?? undefined,
                monthKey: l.date?.slice(0, 7),
                note: l.description,
                authorName: l.author?.name
            }));
        }
        return readDeposits(draft.payload);
    }, [draft.payload, financeAportes]);

    async function addDeposit(amount: number, recordedOn: string) {
        const accountId = bankAccounts[0]?.id;
        if (!accountId) {
            window.alert('Cadastre uma conta corrente na Carteira para registrar o aporte no extrato.');
            return;
        }
        const title = String(trip.title ?? '').trim() || 'Viagem';
        try {
            await createExpense({
                description: `Aporte — ${title}`,
                amount,
                accountId,
                category: EXPENSE_COFRINHO_CATEGORY,
                subcategory: title,
                date: recordedOn,
                isPaid: true,
                isCofrinho: true,
                tripId: trip.id
            });
            window.dispatchEvent(new Event('finance:data-changed'));
            await onFinanceRefresh?.();
        } catch (e) {
            window.alert(e instanceof Error ? e.message : 'Não foi possível registrar o aporte.');
        }
    }

    async function removeDeposit(id: string) {
        if (id.startsWith('finance::')) {
            const expenseId = id.slice('finance::'.length);
            if (!expenseId || !window.confirm('Excluir este aporte? A linha some do Cofrinhos e do extrato (Saídas).')) {
                return;
            }
            try {
                await deleteExpense(expenseId);
                window.dispatchEvent(new Event('finance:data-changed'));
                await onFinanceRefresh?.();
            } catch (e) {
                window.alert(e instanceof Error ? e.message : 'Não foi possível excluir o aporte.');
            }
            return;
        }
        onPatch((d) => {
            const list = readDeposits(d.payload).filter((x) => x.id !== id);
            return patchDeposits(d, list);
        });
    }

    function setExpenses(next: TripExpense[]) {
        onPatch((d) => ({ ...d, payload: { ...d.payload, expenses: next } }));
    }

    function newExpense(partial: Partial<TripExpense> = {}) {
        const today = new Date().toISOString().slice(0, 10);
        return {
            id: crypto.randomUUID(),
            amount: 0,
            category: 'extras',
            description: '',
            spentOn: today,
            paymentMethod: 'pix' as const,
            installments: 1,
            ...partial
        } satisfies TripExpense;
    }

    function addExpense() {
        const created = newExpense();
        const nextCount = (draft.payload.expenses ?? []).length + 1;
        setExpPage(Math.max(1, Math.ceil(nextCount / ORC_LEDGER_PAGE_SIZE)));
        freezeExpenseOrder();
        setExpenses([...(draft.payload.expenses ?? []), created]);
        if (expenseOrderFrozen.current) expenseOrderFrozen.current.push(created.id);
        setEditingExpenseId(created.id);
    }

    function addExpenseInCategory(categoryId: string) {
        const nextCount = (draft.payload.expenses ?? []).length + 1;
        setExpPage(Math.max(1, Math.ceil(nextCount / ORC_LEDGER_PAGE_SIZE)));
        const isBuiltin = ORCAMENTO_CATEGORIES.some((c) => c.id === categoryId);
        const created = newExpense(
            isBuiltin
                ? { category: categoryId, customCategoryId: null }
                : { category: 'extras', customCategoryId: categoryId }
        );
        freezeExpenseOrder();
        setExpenses([...(draft.payload.expenses ?? []), created]);
        if (expenseOrderFrozen.current) expenseOrderFrozen.current.push(created.id);
        setEditingExpenseId(created.id);
    }

    const expenses = useMemo(() => {
        const list = draft.payload.expenses ?? [];
        const frozen = expenseOrderFrozen.current;
        if (frozen?.length) {
            const byId = new Map(list.map((e) => [e.id, e]));
            return frozen.map((id) => byId.get(id)).filter((x): x is TripExpense => Boolean(x));
        }
        return sortExpenses(list);
    }, [draft.payload.expenses, editingExpenseId]);

    const tripExpenses = draft.payload.expenses ?? [];
    const cardForExpense = useMemo(() => {
        const byId = new Map(
            financeMovements
                .filter((line) => line.tripExpenseId)
                .map((line) => [String(line.tripExpenseId), line] as const)
        );
        return (expense: TripExpense) =>
            resolveTripExpenseCard(expense, byId.get(String(expense.id)) ?? null, creditAccounts);
    }, [financeMovements, creditAccounts]);
    const flowMonthKeys = useMemo(
        () => monthKeysFromExpenses(tripExpenses, snap.pace.currentMonthKey, cardForExpense),
        [tripExpenses, snap.pace.currentMonthKey, cardForExpense]
    );

    const activeMonthKey =
        monthKey && flowMonthKeys.includes(monthKey)
            ? monthKey
            : preferredFlowMonthKey(flowMonthKeys, snap.pace.currentMonthKey);

    useEffect(() => {
        if (monthKey && flowMonthKeys.includes(monthKey)) return;
        const fallback = preferredFlowMonthKey(flowMonthKeys, snap.pace.currentMonthKey);
        if (fallback) setMonthKey(fallback);
    }, [flowMonthKeys, monthKey, snap.pace.currentMonthKey]);

    const monthLabel = monthAndYear(activeMonthKey) || monthShortPt(activeMonthKey);
    const monthPayment = useMemo(
        () => paymentBreakdownForMonth(tripExpenses, activeMonthKey, cardForExpense),
        [tripExpenses, activeMonthKey, cardForExpense]
    );
    const flowMonthIndex = flowMonthKeys.indexOf(activeMonthKey);

    const flowRows = useMemo(() => {
        const depositsByMonth = depositsByMonthKey(snap.deposits);
        return buildOrcamentoFlowRows(
            tripExpenses,
            snap,
            draft.startsOn,
            draft.endsOn,
            depositsByMonth,
            cardForExpense
        );
    }, [tripExpenses, snap, draft.startsOn, draft.endsOn, cardForExpense]);

    const categoryRows = useMemo(
        () =>
            snap.categoryRows.map((row) => ({
                ...row,
                monthDue: monthDueForExpenses(
                    tripExpensesForCategory(tripExpenses, row.id),
                    activeMonthKey,
                    cardForExpense
                )
            })),
        [snap.categoryRows, tripExpenses, activeMonthKey, cardForExpense]
    );
    const monthDueTotal = useMemo(
        () => roundMoney(categoryRows.reduce((sum, row) => sum + row.monthDue, 0)),
        [categoryRows]
    );
    const catPageCount = Math.max(1, Math.ceil(categoryRows.length / ORC_LEDGER_PAGE_SIZE));
    const catPageClamped = Math.min(Math.max(1, catPage), catPageCount);
    const catPageStart = (catPageClamped - 1) * ORC_LEDGER_PAGE_SIZE;
    const catPageEnd = Math.min(catPageStart + ORC_LEDGER_PAGE_SIZE, categoryRows.length);
    const pagedCategoryRows = categoryRows.slice(catPageStart, catPageEnd);

    const expTotal = expenses.length;
    const expPageCount = Math.max(1, Math.ceil(expTotal / ORC_LEDGER_PAGE_SIZE));
    const expPageClamped = Math.min(Math.max(1, expPage), expPageCount);
    const expPageStart = (expPageClamped - 1) * ORC_LEDGER_PAGE_SIZE;
    const expPageEnd = Math.min(expPageStart + ORC_LEDGER_PAGE_SIZE, expTotal);
    const pagedExpenses = expenses.slice(expPageStart, expPageEnd);

    useEffect(() => {
        const max = Math.max(1, Math.ceil(snap.categoryRows.length / ORC_LEDGER_PAGE_SIZE));
        setCatPage((p) => Math.min(p, max));
    }, [snap.categoryRows.length]);

    useEffect(() => {
        const max = Math.max(1, Math.ceil(expTotal / ORC_LEDGER_PAGE_SIZE));
        setExpPage((p) => Math.min(p, max));
    }, [expTotal]);

    return (
        <section className="orc-workspace" aria-label="Orçamento da viagem">
            <OrcamentoOverview
                snap={snap}
                perspective={perspective}
                monthLabel={monthLabel}
                monthPayment={monthPayment}
                flowRows={flowRows}
                onOpenHistory={() => setHistoryOpen(true)}
                onOpenAporte={() => setAporteOpen(true)}
            />

            <div className="orc-tables-stack">
                <section className="orc-table-section orc-table-section--categories" aria-labelledby="orc-cat-title">
                    <div className="orc-table-section__head">
                        <h3 id="orc-cat-title" className="orc-table-section__title">
                            Categorias
                        </h3>
                        <div className="orc-cat-perspective">
                            <div className="orc-cat-perspective__modes" role="tablist" aria-label="Perspectiva da tabela">
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={perspective === 'total'}
                                    className={`orc-cat-perspective__btn${perspective === 'total' ? ' is-active' : ''}`}
                                    onClick={() => setPerspective('total')}
                                >
                                    Orçamento total
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={perspective === 'month'}
                                    className={`orc-cat-perspective__btn${perspective === 'month' ? ' is-active' : ''}`}
                                    onClick={() => setPerspective('month')}
                                >
                                    Fluxo mensal
                                </button>
                            </div>
                            {perspective === 'month' ? (
                                <div className="orc-cat-perspective__month" aria-label="Mês do fluxo">
                                    <button
                                        type="button"
                                        className="orc-cat-perspective__nav"
                                        aria-label="Mês anterior"
                                        disabled={flowMonthIndex <= 0}
                                        onClick={() => {
                                            const prev = flowMonthKeys[flowMonthIndex - 1];
                                            if (prev) setMonthKey(prev);
                                        }}
                                    >
                                        <MaterialIcon name="chevron_left" variant="app" opticalSize={18} />
                                    </button>
                                    <span className="orc-cat-perspective__month-label">{monthLabel}</span>
                                    <button
                                        type="button"
                                        className="orc-cat-perspective__nav"
                                        aria-label="Próximo mês"
                                        disabled={flowMonthIndex < 0 || flowMonthIndex >= flowMonthKeys.length - 1}
                                        onClick={() => {
                                            const next = flowMonthKeys[flowMonthIndex + 1];
                                            if (next) setMonthKey(next);
                                        }}
                                    >
                                        <MaterialIcon name="chevron_right" variant="app" opticalSize={18} />
                                    </button>
                                </div>
                            ) : null}
                        </div>
                        <button
                            type="button"
                            className="orc-table-section__add"
                            aria-label="Nova categoria"
                            title="Nova categoria"
                            onClick={addCustomCategory}
                        >
                            <MaterialIcon name="add" variant="app" opticalSize={18} />
                        </button>
                    </div>
                    <div
                        className={`orc-ledger-table orc-ledger-table--categories orc-ledger-table--perspective-${perspective}`}
                        role="table"
                        aria-labelledby="orc-cat-title"
                    >
                        <div className="orc-ledger-table__header" role="row">
                            <span role="columnheader" className="orc-ledger-table__th-name">
                                Categoria
                            </span>
                            {perspective === 'total' ? (
                                <>
                                    <span role="columnheader" className="orc-ledger-table__th-num">
                                        Comprometido
                                    </span>
                                    <span role="columnheader" className="orc-ledger-table__th-num">
                                        Pago
                                    </span>
                                    <span role="columnheader" className="orc-ledger-table__th-num">
                                        A pagar
                                    </span>
                                </>
                            ) : (
                                <span role="columnheader" className="orc-ledger-table__th-num">
                                    Desembolso
                                </span>
                            )}
                            <span role="columnheader" className="orc-ledger-table__th-num">
                                Teto
                            </span>
                            <span role="columnheader" className="orc-ledger-table__th-progress">
                                Uso
                            </span>
                            <span role="columnheader" className="orc-ledger-table__th-actions">
                                <span className="sr-only">Ações</span>
                            </span>
                        </div>
                        <ul className="orc-ledger-table__body" role="rowgroup">
                            {pagedCategoryRows.map((row) => (
                                <CategoryBudgetRow
                                    key={row.id}
                                    row={row}
                                    perspective={perspective}
                                    defaultLabel={defaultOrcamentoCategoryLabel(row.id)}
                                    cap={Number(draft.budgetCaps?.[row.id] ?? row.cap) || 0}
                                    isCustom={!isBuiltinOrcamentoCategory(row.id)}
                                    onCapChange={(v) => setCap(row.id, v)}
                                    onClear={() => clearCap(row.id)}
                                    onLabelChange={(label) => setCategoryLabel(row.id, label)}
                                    onRemove={() => removeBudgetCategory(row.id)}
                                    onEditAppearance={() => setAppearanceCategoryId(row.id)}
                                    onOpen={() => setLedgerCategoryId(row.id)}
                                />
                            ))}
                        </ul>
                        <div className="orc-ledger-table__footer" role="row">
                            <span className="orc-ledger-table__foot-label">
                                {perspective === 'month' ? `Desembolso em ${monthShortPt(activeMonthKey)}` : 'Soma dos tetos'}
                            </span>
                            <span className="orc-ledger-table__foot-value">
                                {perspective === 'month' ? formatBRL(monthDueTotal) : formatBRL(snap.totalCaps)}
                            </span>
                        </div>
                        <OrcLedgerPagination
                            id="orc-cat"
                            label="categorias"
                            page={catPageClamped}
                            pageCount={catPageCount}
                            rangeStart={categoryRows.length === 0 ? 0 : catPageStart + 1}
                            rangeEnd={catPageEnd}
                            total={categoryRows.length}
                            onPage={(p) => setCatPage(p)}
                        />
                    </div>
                </section>

                <section className="orc-table-section orc-table-section--expenses" aria-labelledby="orc-exp-title">
                    <div className="orc-table-section__head">
                        <h3 id="orc-exp-title" className="orc-table-section__title">
                            Lançamentos
                        </h3>
                        <button type="button" className="orc-table-section__add" aria-label="Novo lançamento" onClick={addExpense}>
                            <MaterialIcon name="add" variant="app" opticalSize={18} />
                        </button>
                    </div>
                    <div className="orc-ledger-table orc-ledger-table--expenses" role="table" aria-labelledby="orc-exp-title">
                        <div className="orc-ledger-table__header" role="row">
                            <span role="columnheader" className="orc-ledger-table__th-name">
                                Descrição
                            </span>
                            <span role="columnheader">Categoria</span>
                            <span role="columnheader">Pagamento</span>
                            <span role="columnheader" className="orc-ledger-table__th-num">
                                Data
                            </span>
                            <span role="columnheader" className="orc-ledger-table__th-num">
                                Valor
                            </span>
                            <span role="columnheader">Autor</span>
                            <span role="columnheader" className="orc-ledger-table__th-actions">
                                <span className="sr-only">Ações</span>
                            </span>
                        </div>
                        <ul className="orc-ledger-table__body" role="rowgroup">
                            {expenses.length === 0 ? (
                                <li className="orc-ledger-table__empty" role="row">
                                    <span role="cell">Nenhum gasto lançado ainda.</span>
                                </li>
                            ) : (
                                pagedExpenses.map((ex) => (
                                    <ExpenseRow
                                        key={ex.id}
                                        layout="table"
                                        ex={ex}
                                        destinations={destinations}
                                        creditAccounts={creditAccounts}
                                        bankAccounts={bankAccounts}
                                        cardAccount={cardForExpense(ex)}
                                        isEditing={editingExpenseId === ex.id}
                                        onStartEdit={() => openExpenseEdit(ex.id)}
                                        onEndEdit={closeExpenseEdit}
                                        tripPayload={draft.payload}
                                        author={expenseAuthors?.[ex.id] ?? null}
                                        onChange={(next) =>
                                            setExpenses(expenses.map((x) => (x.id === ex.id ? next : x)))
                                        }
                                        onDelete={() => {
                                            setExpenses(expenses.filter((x) => x.id !== ex.id));
                                            if (expenseOrderFrozen.current) {
                                                expenseOrderFrozen.current = expenseOrderFrozen.current.filter(
                                                    (id) => id !== ex.id
                                                );
                                            }
                                            if (editingExpenseId === ex.id) closeExpenseEdit();
                                        }}
                                    />
                                ))
                            )}
                        </ul>
                        <div
                            className="orc-ledger-table__footer orc-ledger-table__footer--expenses"
                            role="row"
                        >
                            <span className="orc-ledger-table__foot-label">Soma dos gastos</span>
                            <span className="orc-ledger-table__foot-value">{formatBRL(snap.spentTotal)}</span>
                        </div>
                        <OrcLedgerPagination
                            id="orc-exp"
                            label="lançamentos"
                            tone="ouro"
                            page={expPageClamped}
                            pageCount={expPageCount}
                            rangeStart={expTotal === 0 ? 0 : expPageStart + 1}
                            rangeEnd={expPageEnd}
                            total={expTotal}
                            onPage={(p) => setExpPage(p)}
                        />
                    </div>
                </section>
            </div>

            {appearanceCategoryId ? (
                (() => {
                    const row = snap.categoryRows.find((r) => r.id === appearanceCategoryId);
                    if (!row) return null;
                    return (
                        <CategoryAppearancePop
                            label={row.label}
                            icon={row.icon}
                            colorKey={row.color ?? 'turquesa'}
                            onClose={() => setAppearanceCategoryId(null)}
                            onSave={(patch) => setCategoryAppearance(appearanceCategoryId, patch)}
                        />
                    );
                })()
            ) : null}
            {aporteOpen ? <PiggyAportePop onClose={() => setAporteOpen(false)} onSave={addDeposit} /> : null}
            {historyOpen ? (
                <PiggyHistoryPop
                    deposits={depositHistory}
                    onClose={() => setHistoryOpen(false)}
                    onDelete={(id) => {
                        void removeDeposit(id);
                    }}
                />
            ) : null}
            {ledgerCategoryId ? (
                <CategoryLedgerPop
                    row={
                        snap.categoryRows.find((r) => r.id === ledgerCategoryId) ?? {
                            id: ledgerCategoryId,
                            label: ledgerCategoryId,
                            icon: 'folder',
                            color: 'turquesa',
                            used: 0,
                            cap: 0,
                            pay: { pixPaid: 0, cardCommitted: 0, cardInstallmentMonthly: 0 }
                        }
                    }
                    tripRef={{ payload: draft.payload, budgetCaps: draft.budgetCaps }}
                    destinations={destinations}
                    onClose={() => setLedgerCategoryId(null)}
                    onAddExpense={addExpenseInCategory}
                />
            ) : null}
        </section>
    );
}

function OrcLedgerPagination({
    id,
    label,
    tone = 'turquesa',
    page,
    pageCount,
    rangeStart,
    rangeEnd,
    total,
    onPage
}: {
    id: string;
    label: string;
    tone?: 'turquesa' | 'ouro';
    page: number;
    pageCount: number;
    rangeStart: number;
    rangeEnd: number;
    total: number;
    onPage: (p: number) => void;
}) {
    if (total === 0) return null;
    return (
        <nav
            className={`orc-ledger-table__pagination${tone === 'ouro' ? ' orc-ledger-table__pagination--ouro' : ''}`}
            aria-label={`Paginação de ${label}`}
        >
            <button
                type="button"
                className="orc-ledger-table__pagination-btn"
                disabled={page <= 1}
                aria-label="Página anterior"
                onClick={() => onPage(Math.max(1, page - 1))}
            >
                <MaterialIcon name="chevron_left" variant="app" opticalSize={18} />
            </button>
            <p className="orc-ledger-table__pagination-meta" id={`${id}-pagination-meta`}>
                <span className="sr-only">{label}: </span>
                <strong>
                    {rangeStart}–{rangeEnd}
                </strong>{' '}
                de {total}
                <span className="orc-ledger-table__pagination-sep" aria-hidden>
                    ·
                </span>
                Página {page} de {pageCount}
            </p>
            <button
                type="button"
                className="orc-ledger-table__pagination-btn"
                disabled={page >= pageCount}
                aria-label="Próxima página"
                onClick={() => onPage(Math.min(pageCount, page + 1))}
            >
                <MaterialIcon name="chevron_right" variant="app" opticalSize={18} />
            </button>
        </nav>
    );
}

function CategoryBudgetRow({
    row,
    perspective,
    defaultLabel,
    cap,
    isCustom,
    onCapChange,
    onClear,
    onLabelChange,
    onRemove,
    onEditAppearance,
    onOpen
}: {
    row: {
        id: string;
        label: string;
        icon: string;
        color?: OrcamentoCategoryColorKey;
        used: number;
        pct: number;
        paid: number;
        toPay: number;
        monthDue: number;
        pay: { pixPaid: number; cardCommitted: number; cardInstallmentMonthly: number };
    };
    perspective: OrcamentoPerspective;
    defaultLabel: string;
    cap: number;
    isCustom?: boolean;
    onCapChange: (n: number) => void;
    onClear: () => void;
    onLabelChange: (label: string) => void;
    onRemove?: () => void;
    onEditAppearance: () => void;
    onOpen: () => void;
}) {
    const pct = row.pct;
    const over = cap > 0 && row.used > cap;
    const accent = over ? 'var(--v-coral)' : orcamentoCategoryColorCss(row.color);

    return (
        <li
            className={`orc-ledger-table__row orc-ledger-table__row--category${cap > 0 ? ' has-cap' : ''}${over ? ' is-over' : ''}`}
            role="row"
            data-cat={row.id}
            style={{ ['--orc-row-accent' as string]: accent }}
        >
            <span className="orc-ledger-table__cell orc-ledger-table__cell--name" role="cell">
                <button
                    type="button"
                    className="orc-ledger-table__icon-well"
                    aria-label={`Ícone e cor de ${row.label}`}
                    title="Ícone e cor"
                    onClick={(e) => {
                        e.stopPropagation();
                        onEditAppearance();
                    }}
                >
                    <MaterialIcon name={row.icon} variant="app" opticalSize={18} filled />
                </button>
                <CategoryNameInput
                    value={row.label}
                    defaultLabel={defaultLabel}
                    onCommit={onLabelChange}
                />
            </span>
            {perspective === 'total' ? (
                <>
                    <span
                        className="orc-ledger-table__cell orc-ledger-table__cell--num orc-ledger-table__cell--accent"
                        role="cell"
                    >
                        <strong>{formatBRL(row.used)}</strong>
                    </span>
                    <span className="orc-ledger-table__cell orc-ledger-table__cell--num" role="cell">
                        {formatBRL(row.paid)}
                    </span>
                    <span className="orc-ledger-table__cell orc-ledger-table__cell--num" role="cell">
                        {formatBRL(row.toPay)}
                    </span>
                </>
            ) : (
                <span
                    className="orc-ledger-table__cell orc-ledger-table__cell--num orc-ledger-table__cell--accent"
                    role="cell"
                >
                    <strong>{formatBRL(row.monthDue)}</strong>
                </span>
            )}
            <span className="orc-ledger-table__cell orc-ledger-table__cell--cap" role="cell">
                <CategoryCapControl cap={cap} label={row.label} onCapChange={onCapChange} onClear={onClear} />
            </span>
            <span className="orc-ledger-table__cell orc-ledger-table__cell--progress" role="cell">
                {cap > 0 ? (
                    <>
                        <span className="orc-ledger-table__progress-pct">{pct}%</span>
                        <span
                            className="orc-ledger-table__progress"
                            role="progressbar"
                            aria-valuenow={pct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`${pct}% do teto`}
                        >
                            <span style={{ width: `${pct}%` }} />
                        </span>
                    </>
                ) : (
                    <span className="orc-ledger-table__meta-unset">—</span>
                )}
            </span>
            <span className="orc-ledger-table__cell orc-ledger-table__cell--actions" role="cell">
                <button
                    type="button"
                    className="orc-ledger-table__action"
                    aria-label={`Ver gastos de ${row.label}`}
                    title="Extrato da categoria"
                    onClick={onOpen}
                >
                    <MaterialIcon name="receipt_long" variant="app" opticalSize={16} />
                </button>
                {onRemove ? (
                    <button
                        type="button"
                        className="orc-ledger-table__action orc-ledger-table__action--delete"
                        aria-label={`Excluir categoria ${row.label}`}
                        onClick={onRemove}
                    >
                        <DeleteIcon size="sm" />
                    </button>
                ) : null}
            </span>
        </li>
    );
}

function CategoryNameInput({
    value,
    defaultLabel,
    onCommit
}: {
    value: string;
    defaultLabel: string;
    onCommit: (label: string) => void;
}) {
    const [draft, setDraft] = useState(value);

    useEffect(() => {
        setDraft(value);
    }, [value]);

    function commit() {
        const trimmed = draft.trim();
        if (!trimmed) {
            setDraft(value);
            return;
        }
        if (trimmed !== value) onCommit(trimmed);
    }

    return (
        <input
            type="text"
            className="orc-ledger-table__name-input"
            value={draft}
            aria-label="Nome da categoria"
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'Escape') {
                    setDraft(value);
                    e.currentTarget.blur();
                }
            }}
            title={value !== defaultLabel ? `Padrão: ${defaultLabel}` : `Categoria (padrão: ${defaultLabel})`}
        />
    );
}

function CategoryCapControl({
    cap,
    label,
    onCapChange,
    onClear
}: {
    cap: number;
    label: string;
    onCapChange: (n: number) => void;
    onClear: () => void;
}) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState('');
    const cancelEditRef = useRef(false);

    function beginEdit() {
        setEditing(true);
        setDraft(cap > 0 ? String(cap) : '');
    }

    function commitEdit() {
        setEditing(false);
        onCapChange(parseCapInput(draft));
    }

    function handleBlur(e: FocusEvent<HTMLInputElement>) {
        if (e.relatedTarget instanceof HTMLElement && e.relatedTarget.closest('.orc-ledger-table__cap-clear')) return;
        if (cancelEditRef.current) {
            cancelEditRef.current = false;
            setEditing(false);
            return;
        }
        if (!editing) return;
        commitEdit();
    }

    const shown = editing ? draft : cap > 0 ? formatBRL(cap) : '';

    return (
        <div
            className={`orc-ledger-table__cap${cap > 0 ? ' has-value' : ''}${editing ? ' is-focus' : ''}`}
        >
            <input
                type="text"
                inputMode="decimal"
                className="orc-ledger-table__cap-input"
                placeholder="Teto"
                aria-label={`Teto ${label}`}
                value={shown}
                onFocus={beginEdit}
                onBlur={handleBlur}
                onChange={(e) => {
                    if (editing) setDraft(e.target.value);
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                    if (e.key === 'Escape') {
                        cancelEditRef.current = true;
                        e.currentTarget.blur();
                    }
                }}
            />
            {cap > 0 ? (
                <button
                    type="button"
                    className="orc-ledger-table__cap-clear"
                    aria-label={`Limpar teto ${label}`}
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={onClear}
                >
                    <MaterialIcon name="close" variant="app" opticalSize={13} />
                </button>
            ) : null}
        </div>
    );
}
