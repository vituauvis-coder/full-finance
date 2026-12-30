import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
    expenseEditHasFormalRecurrenceGroup,
    expenseShowsRecurrenceEditScope
} from '../../frentes/dinheiro/domain/expenseRecurrenceEdit';
import type { Account, ExpenseSplitSeed, Movement } from '../../lib/types/finance';
import { fetchTripsList } from '../../frentes/viagens/api/trips';
import {
    COFRINHO_POOL_SUBCATEGORY,
    EXPENSE_COFRINHO_CATEGORY,
    isCofrinhoPoolSubcategoryName
} from '../../frentes/dinheiro/domain/cofrinhoConstants';
import { VIAGENS_EXPENSE_CATEGORY } from '../../frentes/dinheiro/domain/cofrinhoMovementLedger';
import { MaterialIcon } from '../icons/MaterialIcon';
import { ExpenseFormPaymentPicker } from './ExpenseFormPaymentPicker';
import {
    buildPaymentMethodOptions,
    isCreditCardType,
    resolvePaymentMethod,
    sortedBankAccounts
} from '../../lib/accounts';
import { EXPENSE_LOAN_PAYMENT_VALUE, isLoanExpense } from '../../lib/loanExpense';
import { normalizeInstitutionKey } from '@motor/dinheiro/account-uniqueness.js';
import { useCategories } from '../../hooks/useCategories';
import {
    CategoriesCatalogScope,
    CategoryCatalogSelect,
    SubcategoryCatalogSelect
} from './categories';
import { DialogForm, DialogFrame } from '../ui/dialog';
import {
    FormActions,
    FormAlert,
    FormDatePicker,
    FormField,
    FormGrid,
    FormInput,
    FormSelect
} from '../ui/form';
import {
    createExpense,
    movementFromFormDate,
    updateExpense,
    type ExpenseFormPayload
} from '../../frentes/dinheiro/api/movements';
import { FinanceApiError } from '../../lib/http';
import {
    MovementRecurrenceEditScope,
    type RecurrenceEditScope
} from './MovementRecurrenceEditScope';
import {
    expenseIsImportedBankMovement,
    expenseRecurrenceSeriesPeers
} from '@motor/dinheiro/expense-recurrence-siblings.js';
import { normalizeSplitScope } from '@motor/dinheiro/split-net.js';
import {
    normalizePaidPeriodKeysToDues,
    parseCashOutConfirmedPeriods
} from '@motor/dinheiro/cash-out-periods.js';
import { expenseCategoryIsAssinatura } from '@motor/dinheiro/credit-installments.js';
import {
    ExpenseInstallmentPreview,
    resolveInstallmentDueDates
} from './ExpenseInstallmentPreview';

type Props = {
    open: boolean;
    editing: Movement | null;
    accounts: Account[];
    /** Para detectar séries sem `recurrenceGroupId` (ex. divisões mensais antigas). */
    allExpenses?: Movement[];
    /** Lista de pagamento = só contas do titular (casa compartilhada). */
    ownerUserId?: string | null;
    splitSeed?: ExpenseSplitSeed | null;
    onClose: () => void;
    onSaved: () => void | Promise<void>;
};

function paidKeysFromExpense(expense: Movement | null | undefined): string[] {
    if (!expense) return [];
    return [...parseCashOutConfirmedPeriods(expense)];
}

function inferSeriesStartFromPeers(
    editing: Movement | null,
    allExpenses: Movement[],
    fallbackDate: string
): string {
    const peers = expenseRecurrenceSeriesPeers(editing, allExpenses);
    if (peers.length >= 1) return movementFromFormDate(peers[0]!);
    return fallbackDate;
}

/** Série «1 lançamento/mês» (PUC etc.) que o formulário converte em contrato N× ao salvar. */
/** Série «1 mês = 1 linha»: o `amount` no banco já é mensal (rateio, aluguel dividido), não total do contrato. */
function expenseFormAmountIsMonthlyPerRow(
    expense: Movement | null,
    allExpenses: Movement[]
): boolean {
    if (!expense) return false;
    if (expense.recurringMonthly === true) return true;
    const n = parseInt(String(expense.installmentCount ?? '1'), 10);
    if (Number.isFinite(n) && n >= 2) return false;
    return expenseRecurrenceSeriesPeers(expense, allExpenses).length >= 2;
}

function formatExpenseFormAmount(value: number): string {
    if (!Number.isFinite(value)) return '';
    const rounded = Math.round(value * 100) / 100;
    return rounded % 1 === 0 ? String(rounded) : rounded.toFixed(2);
}

function expenseEditIsMonthlySeriesContractMigration(
    editing: Movement | null,
    allExpenses: Movement[],
    accounts: Account[]
): boolean {
    if (!editing) return false;
    if (expenseIsImportedBankMovement(editing)) return false;
    const editAcc = accounts.find((a) => a.id === editing.accountId);
    if (editAcc && isCreditCardType(editAcc.type)) return false;
    const rowInst = parseInt(String(editing.installmentCount ?? '1'), 10);
    if (Number.isFinite(rowInst) && rowInst >= 2) return false;
    const peers = expenseRecurrenceSeriesPeers(editing, allExpenses);
    const seriesInst = inferInstallmentFieldCount(editing, allExpenses, accounts);
    return peers.length >= 2 && seriesInst >= 2;
}

function mergedPaidPeriodKeysFromSeriesPeers(
    editing: Movement | null,
    allExpenses: Movement[]
): string[] {
    const peers = expenseRecurrenceSeriesPeers(editing, allExpenses);
    const keys = new Set<string>();
    for (const p of [editing, ...peers]) {
        if (!p) continue;
        for (const k of paidKeysFromExpense(p)) keys.add(k);
    }
    return [...keys].sort();
}

function inferInstallmentFieldCount(
    editing: Movement | null,
    allExpenses: Movement[],
    accounts: Account[] = []
): number {
    if (!editing) return 1;
    if (expenseIsImportedBankMovement(editing)) return 1;
    if (editing.recurringMonthly === true) return 1;
    const editAcc = accounts.find((a) => a.id === editing.accountId);
    const onCredit = !!(editAcc && isCreditCardType(editAcc.type));
    if (onCredit && expenseCategoryIsAssinatura(editing)) return 1;
    const n = parseInt(String(editing.installmentCount ?? '1'), 10);
    if (onCredit && n < 2) {
        const peers = expenseRecurrenceSeriesPeers(editing, allExpenses);
        if (peers.length >= 2) return 1;
    }
    if (Number.isFinite(n) && n >= 2) return n;
    const peers = expenseRecurrenceSeriesPeers(editing, allExpenses);
    if (peers.length >= 2) return peers.length;
    return Number.isFinite(n) && n >= 1 ? n : 1;
}

/** Última cobrança = 1ª data + (N − 1) meses. */
/** Conta: contrato parcelado guarda o total; o formulário mostra valor por mensalidade. */
function expenseFormUsesPerMonthAmount(
    installmentCount: number,
    onCreditCard: boolean,
    loanCategory: boolean
): boolean {
    return installmentCount >= 2 && !onCreditCard && !loanCategory;
}

function seriesEndDateFromInstallmentCount(firstDateIso: string, installmentCount: number): string | null {
    if (installmentCount < 2 || !firstDateIso.trim()) return null;
    const d = new Date(`${firstDateIso.trim().slice(0, 10)}T12:00:00`);
    if (Number.isNaN(d.getTime())) return null;
    const end = new Date(d.getFullYear(), d.getMonth() + installmentCount - 1, d.getDate());
    return end.toISOString().slice(0, 10);
}

export function ExpenseFormModal({
    open,
    editing,
    accounts,
    allExpenses = [],
    ownerUserId = null,
    splitSeed = null,
    onClose,
    onSaved
}: Props) {
    const { categories, refresh: refreshCategories } = useCategories('expense');
    const [loanAccountId, setLoanAccountId] = useState('');
    const [trips, setTrips] = useState<{ id: string; title: string }[]>([]);
    const [tripId, setTripId] = useState('');
    const [paidFromCofrinho, setPaidFromCofrinho] = useState(false);

    const [description, setDescription] = useState('');
    const [amount, setAmount] = useState('');
    const [paymentMethodId, setPaymentMethodId] = useState('');
    const [category, setCategory] = useState('');
    const [subcategory, setSubcategory] = useState('');
    const fromRateio = Boolean(splitSeed?.splitRequestId) && !editing;
    const loanCategory = isLoanExpense({ category, subcategory });
    const linksTrip =
        !fromRateio &&
        (category === VIAGENS_EXPENSE_CATEGORY || category === EXPENSE_COFRINHO_CATEGORY);
    const tripTitleById = useMemo(() => new Map(trips.map((t) => [t.id, t.title])), [trips]);
    const paymentOptions = useMemo(
        () =>
            buildPaymentMethodOptions(accounts, {
                includeLoan: loanCategory,
                ownerUserId: ownerUserId ?? undefined,
                alwaysIncludeAccountIds: editing?.accountId ? [String(editing.accountId)] : undefined
            }),
        [accounts, loanCategory, ownerUserId, editing?.accountId]
    );
    const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
    const [isPaid, setIsPaid] = useState(false);
    const [installments, setInstallments] = useState('1');
    const [paidPeriodKeys, setPaidPeriodKeys] = useState<string[]>([]);
    const [isFixed, setIsFixed] = useState(false);
    const [isCofrinho, setIsCofrinho] = useState(false);
    const [recurringMonthly, setRecurringMonthly] = useState(false);
    const [recurrenceEditScope, setRecurrenceEditScope] = useState<RecurrenceEditScope>('one');
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const selectedAcc = accounts.find((a) => a.id === paymentMethodId);
    const loanDebitAcc = accounts.find((a) => a.id === loanAccountId);
    const installmentAccount: Account | undefined =
        loanCategory && paymentMethodId === EXPENSE_LOAN_PAYMENT_VALUE
            ? loanDebitAcc
            : selectedAcc;

    const nInst = Math.min(99, Math.max(1, parseInt(installments, 10) || 1));
    const paymentIsCredit = !!(selectedAcc && isCreditCardType(selectedAcc.type));
    const sameNameCreditCard = useMemo(() => {
        if (!selectedAcc || paymentIsCredit) return null;
        const key = normalizeInstitutionKey(selectedAcc.name);
        if (!key) return null;
        return (
            accounts.find(
                (a) => isCreditCardType(a.type) && normalizeInstitutionKey(a.name) === key
            ) ?? null
        );
    }, [accounts, paymentIsCredit, selectedAcc]);
    const showRecurrenceEditScope = useMemo(
        () => expenseShowsRecurrenceEditScope(editing, allExpenses),
        [editing, allExpenses]
    );
    const formalRecurrenceSeries = expenseEditHasFormalRecurrenceGroup(editing);
    const showInstallmentsField = !fromRateio;
    /** Assinatura / aluguel contínuo: só recorrente com 1 parcela (sem fim pelo contador). */
    const isSeriesCreate = !editing && !fromRateio && recurringMonthly && nInst < 2;
    const isSeriesEdit = Boolean(editing && showRecurrenceEditScope);
    /** Série mensal antiga → um lançamento com N parcelas (vencimentos automáticos). */
    const seriesEditMigrateContract = Boolean(isSeriesEdit && nInst >= 2);
    /** Conta / PUC / empréstimo: um lançamento, N mensalidades (aparecem mês a mês no filtro). */
    const singleRowInstallments =
        showInstallmentsField && nInst >= 2 && !isSeriesCreate && !seriesEditMigrateContract;
    const showInstallmentPreview =
        (singleRowInstallments || seriesEditMigrateContract) && Boolean(installmentAccount);
    /** Assinatura no cartão / série contínua: 1 cobrança por mês, sem grade de parcelas. */
    const cardRecurringSubscription =
        paymentIsCredit && (recurringMonthly || isSeriesCreate) && nInst < 2 && !loanCategory;
    const showInstallmentsEmbedded = showInstallmentsField && !cardRecurringSubscription;
    /** Recorrente só com 1× — contrato/mensalidade (≥2) não mistura com recorrente infinito. */
    const showRecurringChip =
        !fromRateio && !loanCategory && (nInst < 2 || Boolean(isSeriesEdit && !paymentIsCredit));
    const showRecurrenceScopeUi = Boolean(
        editing && showRecurrenceEditScope && !seriesEditMigrateContract && nInst < 2
    );
    const showBankInstallmentContractChip =
        !fromRateio &&
        nInst >= 2 &&
        !paymentIsCredit &&
        !loanCategory &&
        !recurringMonthly &&
        !seriesEditMigrateContract &&
        !showRecurrenceEditScope;
    const showLoanInstallmentContractChip =
        !fromRateio && loanCategory && nInst >= 2 && !seriesEditMigrateContract;

    const editingSplitMirror = useMemo(() => {
        if (!editing || fromRateio) return false;
        if (editing.splitRequestId) return true;
        return String(editing.description ?? '').trim().toLowerCase().startsWith('divisão');
    }, [editing, fromRateio]);

    function toggleRecurringMonthly() {
        setRecurringMonthly((was) => {
            const next = !was;
            if (next) {
                setInstallments('1');
                if (showRecurrenceEditScope) setRecurrenceEditScope('all');
            }
            return next;
        });
    }

    const dateFieldLabel = useMemo(() => {
        if (fromRateio) return 'Data';
        if (paymentIsCredit) return 'Data da compra';
        if (loanCategory) return nInst >= 2 ? 'Data (1ª mensalidade)' : 'Data';
        if (nInst >= 2 && !recurringMonthly) return 'Data (1ª cobrança)';
        if (recurringMonthly || isSeriesCreate) return 'Data (1º mês)';
        return 'Data';
    }, [fromRateio, paymentIsCredit, loanCategory, nInst, recurringMonthly, isSeriesCreate]);

    const installmentsFieldLabel = useMemo(() => {
        if (paymentIsCredit) return 'Parcelas (cartão)';
        if (isSeriesCreate || isSeriesEdit) return 'Meses';
        if (loanCategory) return 'Mensalidades';
        return 'Parcelas';
    }, [paymentIsCredit, isSeriesCreate, isSeriesEdit, loanCategory]);

    useEffect(() => {
        if (!open) return;
        setError(null);
        if (editing) {
            const loanEdit = isLoanExpense(editing);
            setDescription(editing.description ?? '');
            const isRecurringRowEarly = editing.recurringMonthly === true;
            const instRows = isRecurringRowEarly
                ? 1
                : Math.max(
                      1,
                      parseInt(
                          String(
                              editing.installmentCount ??
                                  inferInstallmentFieldCount(editing, allExpenses, accounts)
                          ),
                          10
                      ) || 1
                  );
            const editAcc = accounts.find((a) => a.id === editing.accountId);
            const editOnCredit = !!(editAcc && isCreditCardType(editAcc.type));
            const rawAmt = Number(editing.amount) || 0;
            const monthlyPerRow = expenseFormAmountIsMonthlyPerRow(editing, allExpenses);
            const showPerMonth =
                expenseFormUsesPerMonthAmount(instRows, editOnCredit, loanEdit) && !monthlyPerRow;
            const displayAmt = showPerMonth && instRows >= 2 ? rawAmt / instRows : rawAmt;
            setAmount(formatExpenseFormAmount(displayAmt));
            if (loanEdit) {
                setPaymentMethodId(EXPENSE_LOAN_PAYMENT_VALUE);
                setLoanAccountId(editing.accountId ?? '');
            } else {
                setPaymentMethodId(editing.accountId ?? '');
                setLoanAccountId('');
            }
            setCategory(editing.category ?? '');
            setSubcategory(editing.subcategory ?? '');
            const formRowDate = movementFromFormDate(editing);
            const migrateSeriesContract = expenseEditIsMonthlySeriesContractMigration(
                editing,
                allExpenses,
                accounts
            );
            const cardAssinaturaEdit = editOnCredit && expenseCategoryIsAssinatura(editing);
            const firstChargeDate = migrateSeriesContract
                ? inferSeriesStartFromPeers(editing, allExpenses, formRowDate)
                : formRowDate;
            setDate(firstChargeDate);
            setIsPaid(editing.isPaid !== false);
            const isRecurringRow = editing.recurringMonthly === true;
            setInstallments(
                String(
                    isRecurringRow || cardAssinaturaEdit
                        ? 1
                        : inferInstallmentFieldCount(editing, allExpenses, accounts)
                )
            );
            const editingInstOne = parseInt(String(editing.installmentCount ?? '1'), 10) < 2;
            setRecurringMonthly(
                isRecurringRow ||
                    cardAssinaturaEdit ||
                    (!migrateSeriesContract &&
                        formalRecurrenceSeries &&
                        !isRecurringRow &&
                        editingInstOne)
            );
            setPaidPeriodKeys(
                migrateSeriesContract
                    ? mergedPaidPeriodKeysFromSeriesPeers(editing, allExpenses)
                    : paidKeysFromExpense(editing)
            );
            setIsFixed(
                editing.isFixed === true ||
                    editing.isFixed === 'true' ||
                    editing.isFixed === 1 ||
                    editing.isFixed === '1'
            );
            setIsCofrinho(!!editing.isCofrinho);
            setTripId(String(editing.tripId ?? '').trim());
            setPaidFromCofrinho(
                editing.paidFromCofrinho === true ||
                    editing.paid_from_cofrinho === true ||
                    editing.paidFromCofrinho === 'true'
            );
            setRecurrenceEditScope('one');
            return;
        }

        if (splitSeed) {
            const src = splitSeed.sourceExpense;
            setDescription(String(src?.description ?? '').trim());
            setAmount(String(splitSeed.splitAmount));
            setPaymentMethodId(paymentOptions[0]?.value ?? '');
            setCategory(String(src?.category ?? '').trim());
            setSubcategory(String(src?.subcategory ?? '').trim());
            setDate(new Date().toISOString().slice(0, 10));
            setIsPaid(false);
            const scope = normalizeSplitScope(splitSeed.splitScope || 'FULL_EXPENSE');
            const srcInst =
                scope === 'FULL_EXPENSE' &&
                splitSeed.sourceInstallmentCount &&
                splitSeed.sourceInstallmentCount >= 2
                    ? Math.min(99, splitSeed.sourceInstallmentCount)
                    : 1;
            setInstallments(String(srcInst));
            setPaidPeriodKeys([]);
            setIsFixed(Boolean(src?.isFixed));
            setIsCofrinho(!!src?.isCofrinho);
            setRecurringMonthly(Boolean(src?.recurrenceGroupId));
            setLoanAccountId('');
            return;
        }

        setDescription('');
        setAmount('');
        setPaymentMethodId(paymentOptions[0]?.value ?? '');
        setCategory('');
        setSubcategory('');
        setDate(new Date().toISOString().slice(0, 10));
        setIsPaid(false);
        setInstallments('1');
        setPaidPeriodKeys([]);
        setIsFixed(false);
        setIsCofrinho(false);
        setTripId('');
        setPaidFromCofrinho(false);
        setRecurringMonthly(false);
        setRecurrenceEditScope('one');
        setLoanAccountId('');
    }, [open, editing, splitSeed, accounts, paymentOptions]);

    useEffect(() => {
        if (!open || fromRateio) return;
        let cancelled = false;
        void fetchTripsList()
            .then((res) => {
                if (cancelled) return;
                setTrips(
                    (res.trips ?? []).map((t) => ({
                        id: t.id,
                        title: String(t.title ?? '').trim() || 'Viagem'
                    }))
                );
            })
            .catch(() => {
                if (!cancelled) setTrips([]);
            });
        return () => {
            cancelled = true;
        };
    }, [open, fromRateio]);

    useEffect(() => {
        if (!open || !tripId) return;
        const title = tripTitleById.get(tripId);
        if (title && linksTrip) setSubcategory(title);
        if (category === EXPENSE_COFRINHO_CATEGORY) setIsCofrinho(true);
    }, [tripId, tripTitleById, linksTrip, category, open]);

    useEffect(() => {
        if (!open || editing || fromRateio) return;
        if (category !== EXPENSE_COFRINHO_CATEGORY || tripId) return;
        if (!subcategory.trim()) setSubcategory(COFRINHO_POOL_SUBCATEGORY);
    }, [category, editing, fromRateio, open, subcategory, tripId]);

    useEffect(() => {
        if (!open || editing || fromRateio) return;
        if (loanCategory) {
            setPaymentMethodId(EXPENSE_LOAN_PAYMENT_VALUE);
            if (!loanAccountId && sortedBankAccounts(accounts)[0]) {
                setLoanAccountId(sortedBankAccounts(accounts)[0].id);
            }
        }
    }, [loanCategory, open, editing, accounts, loanAccountId, fromRateio]);

    useEffect(() => {
        // No rateio o default é pendente: PIX não deve forçar “pago” no aceite.
        if (!open || editing || fromRateio) return;
        const resolved = resolvePaymentMethod(
            paymentMethodId,
            accounts,
            loanCategory ? loanAccountId : undefined
        );
        if (resolved) setIsPaid(resolved.isPaid);
    }, [paymentMethodId, accounts, open, editing, loanAccountId, loanCategory, fromRateio]);

    useEffect(() => {
        if (!open || fromRateio) return;
        if (nInst >= 2 && recurringMonthly) setRecurringMonthly(false);
    }, [nInst, open, fromRateio, recurringMonthly]);

    // Normaliza chaves (YYYY-MM ou dia) para o vencimento canónico de cada parcela.
    useEffect(() => {
        if (!open || !showInstallmentPreview) return;
        const dues = resolveInstallmentDueDates(
            date,
            nInst,
            installmentAccount,
            loanCategory
        );
        if (dues.length < 2) return;
        setPaidPeriodKeys((prev) => {
            const next = normalizePaidPeriodKeysToDues(prev, dues);
            if (next.length === prev.length && next.every((k, i) => k === prev[i])) return prev;
            return next;
        });
    }, [open, showInstallmentPreview, date, nInst, installmentAccount, loanCategory]);

    const title = editing ? 'Editar saída' : fromRateio ? 'Confirmar sua parte do rateio' : 'Nova saída';

    function onPaymentMethodChange(nextId: string) {
        setPaymentMethodId(nextId);
        const resolved = resolvePaymentMethod(
            nextId,
            accounts,
            loanCategory ? loanAccountId : undefined
        );
        const accId = resolved?.accountId ?? nextId;
        const acc = accounts.find((a) => a.id === accId);
        if (acc && isCreditCardType(acc.type)) {
            setIsFixed(false);
        }
    }

    function togglePaidPeriod(periodKey: string) {
        setPaidPeriodKeys((prev) => {
            const monthKey = periodKey.length >= 7 ? periodKey.slice(0, 7) : periodKey;
            const has =
                prev.includes(periodKey) ||
                prev.includes(monthKey) ||
                prev.some((k) => k.startsWith(`${monthKey}-`));
            if (has) {
                return prev.filter(
                    (k) => k !== periodKey && k !== monthKey && !k.startsWith(`${monthKey}-`)
                );
            }
            return [...prev, periodKey];
        });
    }

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const resolved = resolvePaymentMethod(
            paymentMethodId,
            accounts,
            loanCategory ? loanAccountId : undefined
        );
        const accountId = resolved?.accountId ?? paymentMethodId;
        const payAccount = accounts.find((a) => a.id === accountId);
        const onCreditCard = !!(payAccount && isCreditCardType(payAccount.type));
        if (loanCategory && paymentMethodId === EXPENSE_LOAN_PAYMENT_VALUE && !loanAccountId) {
            setError('Selecione a conta de débito do empréstimo.');
            return;
        }
        const n = Math.min(99, Math.max(1, parseInt(installments, 10) || 1));
        const cardAssinaturaSave = onCreditCard && expenseCategoryIsAssinatura({ category });
        const useInstallments = cardAssinaturaSave
            ? 1
            : seriesEditMigrateContract
              ? n
              : isSeriesCreate || isSeriesEdit
                ? 1
                : fromRateio && n >= 2
                  ? n
                  : showInstallmentsField
                    ? n
                    : 1;
        const contractFirstDate =
            seriesEditMigrateContract && editing
                ? inferSeriesStartFromPeers(editing, allExpenses, date)
                : date;
        const seriesEndIso = seriesEndDateFromInstallmentCount(contractFirstDate, n);
        const wantsInfiniteRecurring =
            !fromRateio && recurringMonthly && !seriesEditMigrateContract && n < 2;
        const effectiveRecurrenceScope: RecurrenceEditScope = seriesEditMigrateContract
            ? 'all'
            : wantsInfiniteRecurring && isSeriesEdit
              ? 'all'
              : recurrenceEditScope;
        const cofrinhoFlag =
            category === EXPENSE_COFRINHO_CATEGORY
                ? true
                : fromRateio
                  ? !!splitSeed?.sourceExpense?.isCofrinho || isCofrinho
                  : isCofrinho;
        const perMonth = parseFloat(amount);
        const monthlyPerRow =
            Boolean(editing) && expenseFormAmountIsMonthlyPerRow(editing, allExpenses);
        const storedAmount =
            expenseFormUsesPerMonthAmount(useInstallments, onCreditCard, loanCategory) && !monthlyPerRow
                ? perMonth * useInstallments
                : perMonth;
        const payload: ExpenseFormPayload = {
            description: description.trim(),
            amount: storedAmount,
            accountId,
            category,
            subcategory: subcategory || null,
            date: seriesEditMigrateContract ? contractFirstDate : date,
            isPaid: editing || fromRateio ? isPaid : (resolved?.isPaid ?? isPaid),
            installmentCount: useInstallments,
            isFixed: onCreditCard ? false : isFixed,
            isCofrinho: cofrinhoFlag,
            recurringMonthly:
                !fromRateio && (recurringMonthly || cardAssinaturaSave) && useInstallments < 2
                    ? true
                    : undefined,
            ...(editing && showRecurrenceEditScope && !seriesEditMigrateContract
                ? { recurrenceEditScope: effectiveRecurrenceScope }
                : {}),
            ...(editing?.seriesAccountFrom ? { seriesAccountFrom: editing.seriesAccountFrom } : {}),
            ...(seriesEditMigrateContract ? { recurrenceEditScope: 'all' as const } : {}),
            ...(isSeriesCreate && seriesEndIso ? { seriesEndDate: seriesEndIso } : {}),
            ...(isSeriesEdit &&
            !wantsInfiniteRecurring &&
            !seriesEditMigrateContract &&
            effectiveRecurrenceScope !== 'one' &&
            seriesEndIso
                ? { seriesEndDate: seriesEndIso }
                : {}),
            ...(tripId ? { tripId } : {}),
            ...(category === VIAGENS_EXPENSE_CATEGORY && paidFromCofrinho ? { paidFromCofrinho: true } : {}),
            ...(fromRateio && splitSeed?.splitRequestId
                ? { splitRequestId: splitSeed.splitRequestId }
                : {})
        };
        if (useInstallments >= 2) {
            payload.cashOutConfirmedPeriods =
                paidPeriodKeys.length > 0 ? JSON.stringify(paidPeriodKeys) : null;
        }
        if (!payload.description || !payload.category || !payload.accountId) {
            setError('Preencha descrição, categoria e forma de pagamento.');
            return;
        }
        if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
            setError('Valor inválido.');
            return;
        }
        setSaving(true);
        setError(null);
        try {
            if (editing) await updateExpense(editing.id, payload, { revision: editing.revision });
            else await createExpense(payload);
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('finance:data-changed'));
            }
            await onSaved();
            onClose();
        } catch (err) {
            if (err instanceof FinanceApiError && err.isStaleRevision) {
                setError(err.message);
                try {
                    await onSaved();
                } catch {
                    /* recarregar lista se o pai suportar */
                }
            } else {
                setError(err instanceof Error ? err.message : 'Erro ao salvar');
            }
        } finally {
            setSaving(false);
        }
    }

    return (
        <DialogFrame
            id="expense-modal"
            open={open}
            title={title}
            onClose={onClose}
            size="md"
            panelClassName="expense-form-modal__panel"
        >
            <CategoriesCatalogScope kind="expense" onRefresh={refreshCategories}>
                <DialogForm className="ui-form expense-form-modal" onSubmit={(e) => void onSubmit(e)}>
                <FormAlert message={error} />
                {fromRateio ? (
                    <p className="expense-form-modal__rateio-hint">
                        Preencha e salve sua saída para concluir o aceite. O estorno ao solicitante
                        só é gerado quando você marcar sua parte como paga.
                    </p>
                ) : null}
                {editingSplitMirror ? (
                    <p className="expense-form-modal__rateio-hint" role="note">
                        Saída criada por rateio aceito: o valor do campo é a{' '}
                        <strong>sua parte por mês</strong> (ex.: R$ 1.250). Salvar aqui altera só os{' '}
                        <strong>seus</strong> lançamentos; o pedido e a conta de quem dividiu não mudam.
                        Para repetir em 2027: <strong>Recorrente mensal</strong>, parcelas em{' '}
                        <strong>1</strong>, data do 1º mês e escopo <strong>Todas da série</strong>.
                    </p>
                ) : null}

                <FormGrid columns={2}>
                    <CategoryCatalogSelect
                        id="expense-category-select"
                        value={category}
                        categories={categories}
                        required
                        onChange={(v) => {
                            setCategory(v);
                            setSubcategory('');
                        }}
                    />
                    <SubcategoryCatalogSelect
                        id="expense-subcategory-select"
                        parentCategoryName={category}
                        value={subcategory}
                        categories={categories}
                        onChange={setSubcategory}
                        allowCatalog={category !== EXPENSE_COFRINHO_CATEGORY}
                        leadingOptions={
                            category === EXPENSE_COFRINHO_CATEGORY ? (
                                <option value={COFRINHO_POOL_SUBCATEGORY}>Pool — aguardar alocação</option>
                            ) : null
                        }
                    />
                </FormGrid>

                {category === EXPENSE_COFRINHO_CATEGORY && !fromRateio ? (
                    <p className="expense-form-modal__hint" role="note">
                        {isCofrinhoPoolSubcategoryName(subcategory) ? (
                            <>
                                Comissão, PLR ou décimo: grave no <strong>{COFRINHO_POOL_SUBCATEGORY}</strong> e
                                distribua nas caixinhas em <strong>Cofrinhos</strong>.
                            </>
                        ) : subcategory.trim() ? (
                            <>
                                Aporte direto na caixinha «{subcategory}» (conta 1× aqui). Para holerite/PLR,
                                use <strong>{COFRINHO_POOL_SUBCATEGORY}</strong> e distribua depois em Cofrinhos
                                — não repita o mesmo valor nas duas formas.
                            </>
                        ) : null}
                    </p>
                ) : null}

                {linksTrip ? (
                    <FormField id="expense-trip-select" label="Viagem">
                        <FormSelect
                            id="expense-trip-select"
                            value={tripId}
                            onChange={(e) => {
                                const id = e.target.value;
                                setTripId(id);
                                if (!id) return;
                                const title = tripTitleById.get(id);
                                if (title) setSubcategory(title);
                            }}
                        >
                            <option value="">Sem vínculo com viagem</option>
                            {trips.map((t) => (
                                <option key={t.id} value={t.id}>
                                    {t.title}
                                </option>
                            ))}
                            {tripId && !trips.some((t) => t.id === tripId) ? (
                                <option value={tripId}>Viagem (legado)</option>
                            ) : null}
                        </FormSelect>
                        <p className="expense-form-modal__hint viagens-muted">
                            A subcategoria vira o nome da viagem no extrato.
                        </p>
                    </FormField>
                ) : null}

                <FormGrid columns={2} className="expense-form-modal__desc-date">
                    <FormField id="expense-description" label="Descrição">
                        <FormInput
                            id="expense-description"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            required
                            autoComplete="off"
                            placeholder="Ex.: Mercado, aluguel…"
                        />
                    </FormField>
                    <div
                        className={`expense-form-modal__date-field${
                            paymentIsCredit && nInst >= 2 ? ' expense-form-modal__date-field--tip' : ''
                        }`}
                        {...(paymentIsCredit && nInst >= 2
                            ? {
                                  'data-tooltip':
                                      'A 1ª parcela na fatura depende do fechamento e vencimento do cartão.'
                              }
                            : {})}
                    >
                        <FormField id="expense-date" label={dateFieldLabel}>
                            <FormDatePicker
                                id="expense-date"
                                value={date}
                                onChange={setDate}
                                required
                                placeholder="Data"
                                disabled={fromRateio}
                            />
                        </FormField>
                    </div>
                </FormGrid>

                <div className="expense-form-modal__options-row" role="group" aria-label="Opções">
                    <div className="expense-form-modal__chips">
                        <button
                            type="button"
                            className={`expense-form-modal__chip${isFixed ? ' is-on' : ''}`}
                            aria-pressed={isFixed}
                            onClick={() => setIsFixed((v) => !v)}
                        >
                            <MaterialIcon name="push_pin" variant="app" opticalSize={17} aria-hidden />
                            Fixa
                        </button>
                        {!fromRateio && category !== EXPENSE_COFRINHO_CATEGORY ? (
                            <button
                                type="button"
                                className={`expense-form-modal__chip${isCofrinho ? ' is-on' : ''}`}
                                aria-pressed={isCofrinho}
                                onClick={() => setIsCofrinho((v) => !v)}
                            >
                                <MaterialIcon name="savings" variant="app" opticalSize={17} aria-hidden />
                                Cofrinho
                            </button>
                        ) : null}
                        {category === VIAGENS_EXPENSE_CATEGORY && tripId ? (
                            <button
                                type="button"
                                className={`expense-form-modal__chip${paidFromCofrinho ? ' is-on' : ''}`}
                                aria-pressed={paidFromCofrinho}
                                onClick={() => setPaidFromCofrinho((v) => !v)}
                            >
                                <MaterialIcon name="account_balance_wallet" variant="app" opticalSize={17} aria-hidden />
                                Pago do cofrinho
                            </button>
                        ) : null}
                        {editing || fromRateio ? (
                            <button
                                type="button"
                                className={`expense-form-modal__chip${isPaid ? ' is-on' : ''}`}
                                aria-pressed={isPaid}
                                onClick={() => setIsPaid((v) => !v)}
                            >
                                <MaterialIcon name="check_circle" variant="app" opticalSize={17} aria-hidden />
                                Pago
                            </button>
                        ) : null}
                        {showRecurringChip ? (
                            <button
                                type="button"
                                className={`expense-form-modal__chip${recurringMonthly ? ' is-on' : ''}`}
                                aria-pressed={recurringMonthly}
                                onClick={toggleRecurringMonthly}
                                title={
                                    paymentIsCredit
                                        ? 'Assinatura na fatura do cartão — 1× por mês, sem parcelas'
                                        : 'Conta fixa contínua (aluguel): um lançamento, aparece todo mês. Ao editar série antiga, salve em «Todas» para virar um só.'
                                }
                            >
                                <MaterialIcon name="event_repeat" variant="app" opticalSize={17} aria-hidden />
                                Recorrente mensal
                            </button>
                        ) : seriesEditMigrateContract ? (
                            <span
                                className="expense-form-modal__chip is-on expense-form-modal__chip--static"
                                title="Ao salvar, vira um único lançamento com N mensalidades (não precisa de série mensal)"
                            >
                                <MaterialIcon name="calendar_month" variant="app" opticalSize={17} aria-hidden />
                                Contrato {nInst}×
                            </span>
                        ) : showLoanInstallmentContractChip ? (
                            <span
                                className="expense-form-modal__chip is-on expense-form-modal__chip--static"
                                title="Empréstimo com fim — marque os meses pagos na grade abaixo"
                            >
                                <MaterialIcon name="calendar_month" variant="app" opticalSize={17} aria-hidden />
                                Empréstimo {nInst}×
                            </span>
                        ) : showBankInstallmentContractChip ? (
                            <span
                                className="expense-form-modal__chip is-on expense-form-modal__chip--static"
                                title="Compromisso fixo com fim (PUC, plano anual em conta) — marque os meses no caixa"
                            >
                                <MaterialIcon name="calendar_month" variant="app" opticalSize={17} aria-hidden />
                                Contrato {nInst}×
                            </span>
                        ) : showRecurrenceEditScope ? (
                            <span
                                className="expense-form-modal__chip is-on expense-form-modal__chip--static"
                                title="Vários lançamentos (um por mês). Para PUC/empréstimo, use 2+ parcelas e salve — vira contrato automático."
                            >
                                <MaterialIcon name="event_repeat" variant="app" opticalSize={17} aria-hidden />
                                Série mensal
                            </span>
                        ) : null}
                    </div>
                </div>

                <FormGrid columns={2} className="expense-form-modal__amount-pay">
                    <FormField
                        id="expense-amount"
                        label={
                            fromRateio && nInst >= 2
                                ? 'Valor por parcela (R$)'
                                : expenseFormUsesPerMonthAmount(nInst, paymentIsCredit, loanCategory)
                                  ? 'Valor por mensalidade (R$)'
                                  : 'Valor (R$)'
                        }
                    >
                        <FormInput
                            id="expense-amount"
                            type="number"
                            step="0.01"
                            min="0"
                            inputMode="decimal"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            required
                            readOnly={fromRateio}
                            className={fromRateio ? 'input-readonly-locked' : undefined}
                            placeholder="0,00"
                        />
                    </FormField>
                    <FormField id="expense-payment-wrap" label="Forma de pagamento">
                        <ExpenseFormPaymentPicker
                            paymentMethodId={paymentMethodId}
                            onChange={onPaymentMethodChange}
                            paymentOptions={paymentOptions}
                            loanMode={loanCategory && paymentMethodId === EXPENSE_LOAN_PAYMENT_VALUE}
                        />
                    </FormField>
                </FormGrid>
                {sameNameCreditCard ? (
                    <p className="expense-form-modal__hint">
                        Compra no cartão: escolha {sameNameCreditCard.name} (crédito) para usar o
                        fechamento da fatura.
                    </p>
                ) : null}

                {loanCategory && paymentMethodId === EXPENSE_LOAN_PAYMENT_VALUE ? (
                    <FormField id="expense-loan-account" label="Conta de débito (empréstimo)">
                        <FormSelect
                            id="expense-loan-account"
                            value={loanAccountId}
                            onChange={(e) => setLoanAccountId(e.target.value)}
                            required
                        >
                            <option value="">Selecione…</option>
                            {sortedBankAccounts(accounts).map((a) => (
                                <option key={a.id} value={a.id}>
                                    {a.name}
                                </option>
                            ))}
                        </FormSelect>
                    </FormField>
                ) : null}

                {showInstallmentsEmbedded ? (
                    <ExpenseInstallmentPreview
                        embedded
                        installmentsLabel={installmentsFieldLabel}
                        installmentsValue={installments}
                        onInstallmentsChange={setInstallments}
                        installmentsReadOnly={fromRateio}
                        date={date}
                        installmentCount={nInst}
                        amount={
                            expenseFormUsesPerMonthAmount(nInst, paymentIsCredit, loanCategory)
                                ? (parseFloat(amount) || 0) * nInst
                                : parseFloat(amount) || 0
                        }
                        account={installmentAccount}
                        loan={loanCategory}
                        paidKeys={paidPeriodKeys}
                        onTogglePeriod={togglePaidPeriod}
                    />
                ) : null}

                {showRecurrenceScopeUi ? (
                    <MovementRecurrenceEditScope
                        movementKind="expense"
                        value={recurrenceEditScope}
                        onChange={setRecurrenceEditScope}
                    />
                ) : null}

                <FormActions
                    onCancel={onClose}
                    busy={saving}
                    submitLabel={fromRateio ? 'Aceitar e lançar' : 'Salvar'}
                />
            </DialogForm>
            </CategoriesCatalogScope>
        </DialogFrame>
    );
}
