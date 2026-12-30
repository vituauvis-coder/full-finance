import { useEffect, useMemo, useRef, useState, type FocusEvent } from 'react';
import { createExpense, deleteExpense } from '../../../dinheiro/api/movements';
import { EXPENSE_COFRINHO_CATEGORY } from '../../../dinheiro/domain/cofrinhoConstants';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import type { Trip, TripCofrinhoMeta, TripDestination, TripExpense, TripFinanceMovementLine } from '../../types';
import { formatBRL } from '../../utils/map-utils';
import type { TripDraft } from '../ViagemFicha';
import {
    buildOrcamentoSnapshot,
    resolveTripExpenseCard,
    ORCAMENTO_CATEGORIES,
    defaultOrcamentoCategoryLabel,
    isBuiltinOrcamentoCategory,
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
import { OrcamentoOverview } from './OrcamentoOverview';
import { OrcamentoPaymentStrip } from './OrcamentoPaymentStrip';
import { PiggyHistoryPop } from './PiggyHistoryPop';
import { useTripFinanceAccounts } from '../../hooks/useTripFinanceAccounts';
import '../../styles/orcamento-workspace.css';

function sortExpenses(list: TripExpense[]): TripExpense[] {
    return [...list].sort((a, b) => String(b.spentOn ?? '').localeCompare(String(a.spentOn ?? '')));
}

const ORC_LEDGER_PAGE_SIZE = 8;

function preferredPlanMonthKey(monthKeys: string[], currentMonthKey: string): string {
    if (monthKeys.includes(currentMonthKey)) return currentMonthKey;
    const upcoming = monthKeys.find((key) => key >= currentMonthKey);
    if (upcoming) return upcoming;
    return monthKeys.at(-1) ?? currentMonthKey;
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
    creditAccounts?: TripCreditAccountOption[];
    bankAccounts?: { id: string; name: string }[];
    onFinanceRefresh?: () => void | Promise<void>;
    /** Ambiente isolado: não busca a Carteira pessoal nem grava no Dinheiro. */
    isolatedFinance?: boolean;
    creditAccountsLoading?: boolean;
};

export function TripOrcamentoPanel({
    trip,
    draft,
    onPatch,
    onFlushSave,
    expenseAuthors,
    financeMovements = [],
    tripCofrinhoMeta = null,
    creditAccounts: creditAccountsProp,
    bankAccounts: bankAccountsProp,
    onFinanceRefresh,
    isolatedFinance = false,
    creditAccountsLoading = false
}: Props) {
    const loadedAccounts = useTripFinanceAccounts(!isolatedFinance && creditAccountsProp == null);
    const creditAccounts = creditAccountsProp ?? loadedAccounts.creditAccounts;
    const bankAccounts = bankAccountsProp ?? loadedAccounts.bankAccounts;
    const cardsLoading = creditAccountsLoading || (!isolatedFinance && creditAccountsProp == null && loadedAccounts.loading);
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
    const [monthKey, setMonthKey] = useState<string | null>(null);
    const expenseOrderFrozen = useRef<string[] | null>(null);
    const expenseEditSnapshot = useRef<TripExpense | null>(null);
    const destinations = draft.payload.destinations ?? [];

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
        const current = (draft.payload.expenses ?? []).find((expense) => expense.id === id) ?? null;
        expenseEditSnapshot.current = current ? { ...current, installmentFunding: { ...(current.installmentFunding ?? {}) } } : null;
        setEditingExpenseId(id);
    }

    function closeExpenseEdit() {
        setEditingExpenseId(null);
        expenseOrderFrozen.current = null;
        expenseEditSnapshot.current = null;
        window.setTimeout(() => void onFlushSave?.(), 80);
    }

    function cancelExpenseEdit() {
        const snapshot = expenseEditSnapshot.current;
        if (snapshot) {
            onPatch((d) => ({
                ...d,
                payload: {
                    ...d.payload,
                    expenses: (d.payload.expenses ?? []).map((expense) =>
                        expense.id === snapshot.id ? snapshot : expense
                    )
                }
            }));
        }
        setEditingExpenseId(null);
        expenseOrderFrozen.current = null;
        expenseEditSnapshot.current = null;
        window.setTimeout(() => void onFlushSave?.(), 80);
    }

    async function saveExpenseOrigin(next: TripExpense) {
        onPatch((d) => ({
            ...d,
            payload: {
                ...d.payload,
                expenses: (d.payload.expenses ?? []).map((expense) => {
                    if (expense.id !== next.id) return expense;
                    return {
                        ...next,
                        accountId: next.accountId ?? expense.accountId ?? expense.account_id ?? null,
                        account_id: next.account_id ?? next.accountId ?? expense.account_id ?? expense.accountId ?? null,
                        financeExpenseId:
                            next.financeExpenseId ?? expense.financeExpenseId ?? expense.finance_expense_id ?? null,
                        finance_expense_id:
                            next.finance_expense_id ??
                            next.financeExpenseId ??
                            expense.finance_expense_id ??
                            expense.financeExpenseId ??
                            null,
                        paidFromCofrinho: expense.paidFromCofrinho,
                        paid_from_cofrinho: expense.paid_from_cofrinho
                    };
                })
            }
        }));
        expenseEditSnapshot.current = {
            ...next,
            installmentFunding: { ...(next.installmentFunding ?? {}) }
        };
        await onFlushSave?.();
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
        if (isolatedFinance) {
            window.alert('Ambiente isolado: aportes não são gravados no Dinheiro pessoal.');
            return;
        }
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
        if (isolatedFinance) {
            window.alert('Ambiente isolado: aportes não são gravados no Dinheiro pessoal.');
            return;
        }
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
        expenseEditSnapshot.current = { ...created };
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
        expenseEditSnapshot.current = { ...created };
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

    const financeByExpense = useMemo(() => {
        return new Map(
            financeMovements
                .filter((line) => line.tripExpenseId)
                .map((line) => [String(line.tripExpenseId), line] as const)
        );
    }, [financeMovements]);
    const cardForExpense = useMemo(() => {
        return (expense: TripExpense) =>
            resolveTripExpenseCard(expense, financeByExpense.get(String(expense.id)) ?? null, creditAccounts);
    }, [financeByExpense, creditAccounts]);
    const planMonthKeys = useMemo(
        () => snap.monthlyPlan.map((row: { monthKey: string }) => row.monthKey),
        [snap.monthlyPlan]
    );

    const activeMonthKey =
        monthKey && planMonthKeys.includes(monthKey)
            ? monthKey
            : preferredPlanMonthKey(planMonthKeys, snap.pace.currentMonthKey);

    useEffect(() => {
        if (monthKey && planMonthKeys.includes(monthKey)) return;
        const fallback = preferredPlanMonthKey(planMonthKeys, snap.pace.currentMonthKey);
        if (fallback) setMonthKey(fallback);
    }, [planMonthKeys, monthKey, snap.pace.currentMonthKey]);

    const categoryRows = snap.categoryRows;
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
                monthKey={activeMonthKey}
                onMonthKey={setMonthKey}
                onOpenHistory={() => setHistoryOpen(true)}
                onOpenAporte={() => setAporteOpen(true)}
            />

            <div className="orc-tables-stack">
                <section className="orc-table-section orc-table-section--categories" aria-labelledby="orc-cat-title">
                    <div className="orc-table-section__head">
                        <h3 id="orc-cat-title" className="orc-table-section__title">
                            Categorias
                        </h3>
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
                        className="orc-ledger-table orc-ledger-table--categories orc-ledger-table--perspective-total"
                        role="table"
                        aria-labelledby="orc-cat-title"
                    >
                        <div className="orc-ledger-table__header" role="row">
                            <span role="columnheader" className="orc-ledger-table__th-name">
                                Categoria
                            </span>
                            <span role="columnheader" className="orc-ledger-table__th-num">
                                Comprometido
                            </span>
                            <span role="columnheader" className="orc-ledger-table__th-num">
                                Pago
                            </span>
                            <span role="columnheader" className="orc-ledger-table__th-num">
                                A pagar
                            </span>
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
                            <span className="orc-ledger-table__foot-label">Soma dos tetos</span>
                            <span className="orc-ledger-table__foot-value">{formatBRL(snap.totalCaps)}</span>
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
                    <OrcamentoPaymentStrip
                        total={snap.spentTotal}
                        pixPaid={snap.expensePay.pixPaid}
                        cardSingle={snap.expensePay.cardSingle ?? 0}
                        cardInstallmentTotal={snap.expensePay.cardInstallmentTotal ?? 0}
                        cardInstallmentMonthly={snap.expensePay.cardInstallmentMonthly}
                    />
                    <div className="orc-ledger-table orc-ledger-table--expenses" role="table" aria-labelledby="orc-exp-title">
                        <div className="orc-ledger-table__header" role="row">
                            <span role="columnheader" className="orc-ledger-table__th-name">
                                Descrição
                            </span>
                            <span role="columnheader">Categoria</span>
                            <span role="columnheader">Pagamento</span>
                            <span role="columnheader">Origem</span>
                            <span role="columnheader">Confirmação</span>
                            <span role="columnheader">Parcelas</span>
                            <span role="columnheader">Status</span>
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
                                        creditAccountsLoading={cardsLoading}
                                        bankAccounts={bankAccounts}
                                        cardAccount={cardForExpense(ex)}
                                        financeLine={financeByExpense.get(String(ex.id)) ?? null}
                                        isEditing={editingExpenseId === ex.id}
                                        onStartEdit={() => openExpenseEdit(ex.id)}
                                        onEndEdit={closeExpenseEdit}
                                        onCancel={cancelExpenseEdit}
                                        onSaveOrigin={saveExpenseOrigin}
                                        currentMeta={snap.accumulation.meta}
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
                    rendimento={snap.cofrinhoRendimento}
                    retiradas={financeMovements.filter(
                        (line) => line.ledgerKind === 'gasto_cofrinho' && line.tripExpenseId
                    )}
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
                    onEditExpense={(expenseId) => {
                        setLedgerCategoryId(null);
                        openExpenseEdit(expenseId);
                    }}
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
        pay: { pixPaid: number; cardCommitted: number; cardInstallmentMonthly: number };
    };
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
    const overage = over ? row.used - cap : 0;
    const barPct = Math.min(100, pct);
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
            <span className="orc-ledger-table__cell orc-ledger-table__cell--cap" role="cell">
                <CategoryCapControl cap={cap} label={row.label} onCapChange={onCapChange} onClear={onClear} />
            </span>
            <span className="orc-ledger-table__cell orc-ledger-table__cell--progress" role="cell">
                {cap > 0 ? (
                    <>
                        <span className={`orc-ledger-table__progress-pct${over ? ' is-over' : ''}`}>
                            {over ? `+${formatBRL(overage)}` : `${pct}%`}
                        </span>
                        <span
                            className="orc-ledger-table__progress"
                            role="progressbar"
                            aria-valuenow={barPct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={
                                over
                                    ? `Teto ultrapassado em ${formatBRL(overage)}`
                                    : `${pct}% do teto`
                            }
                        >
                            <span style={{ width: `${barPct}%` }} />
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
