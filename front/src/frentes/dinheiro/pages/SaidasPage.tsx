import { useCallback, useEffect, useMemo, useState } from 'react';
import { acceptedOutgoingSplits } from '../../dashboard/domain/splitRequestsForBalance';
import { MovementSummaryCard, MovementSummaryCardsGrid } from '../../../components/finance/MovementSummaryCard';
import { MovementsTable } from '../../../components/finance/MovementsTable';
import { ExpenseFormModal } from '../../../components/finance/ExpenseFormModal';
import { ExpenseDetailModal } from '../../../components/finance/ExpenseDetailModal';
import { TablePaginationBar } from '../../../components/finance/TablePaginationBar';
import { CategoryTreemap } from '../../../components/finance/CategoryTreemap';
import { MovementListFilterRibbon } from '../../../components/finance/MovementListFilterRibbon';
import { useFinanceData } from '../../../app/FinanceDataProvider';
import { formatBRL } from '../../../lib/format';
import {
    ALL_YEARS_PERIOD,
    CIVIL_YEAR_PERIOD,
    expenseInstallmentListPeriodForPills,
    getPeriodDateBounds,
    isAllYearsPeriod,
    isCivilYearPeriod,
    isExpenseInstallmentMonthRingMode,
    MONTH_NAMES,
    monthIndexFromPeriod
} from '../../../lib/period';
import { expenseIsImportedBankMovement } from '@motor/dinheiro/expense-recurrence-siblings.js';
import { resolveExpenseMovementAccount } from '../../../lib/expenseMovementAccount';
import {
    expandInstallmentRowsForExpenseList,
    expenseInstallmentRowDisplayDate,
    isExpenseInstallmentTableRow,
    type ExpenseInstallmentTableRow
} from '../domain/expenseInstallmentTableRows';
import { useCivilPeriodState } from '../../../hooks/useCivilPeriodState';
import { accountName, type ListFilter } from '../../../lib/movementList';
import { expenseRowDisplayDate, filterExpensesInPeriod } from '../../../lib/filterExpensesInPeriod';
import { capCofrinhoTreemapBlocks, capTreemapBlocks, EXPENSE_TREEMAP_PALETTE } from '../../../lib/treemapData';
import { buildExpenseTreemapBlocks } from '../../../lib/expenseTreemap';
import { useTablePagination } from '../../../hooks/useTablePagination';
import { MOVEMENT_LEDGER_PAGE_SIZE_KEY } from '../../../lib/tablePagination';
import { compareExpenseRows, useMovementSort, type ExpenseSortKey } from '../../../hooks/useMovementSort';
import {
    EXPENSE_SORT_KEYS,
    EXPENSES_LEDGER_SORT_STORAGE_KEY
} from '../../../lib/movementLedgerStorage';
import { useExpensesLedgerViewMode } from '../../../hooks/useExpensesLedgerViewMode';
import {
    buildExpenseInvoiceBundles,
    expenseAfterMarkPaid,
    expenseCreditCardInvoiceFullyPaid,
    isExpenseInvoiceRowId,
    splitExpenseLedgerRows
} from '../domain/expenseLedgerBuckets';
import { ExpensesTabbedLedger } from '../components/ExpensesTabbedLedger';
import { MovementsLedgerPanel } from '../components/MovementsLedgerPanel';
import { usePeriodSyncedDrawerDates } from '../../../hooks/usePeriodSyncedDrawerDates';
import { ExpenseBatchModal } from '../../../components/finance/ExpenseBatchModal';
import {
    cashOutRemovalKeysForDueDate,
    creditCardExpenseNeedsPeriodCashConfirm,
    expenseCashOutPeriodKey,
    expenseDueInListPeriod,
    expenseRowAppearsPaid,
    seriesMonthPaidOnHiddenContract,
    expenseRowCanConfirmCashOut,
    filterCashOutConfirmedAfterRemoval,
    removeCashOutPaidOnKeys,
    planExpenseUnpaidCashOutToggle,
    resolveExpenseToggleExpenseId
} from '../../../lib/expenseRowCashOut';
import { MovementsPageSkeleton } from '../../../components/skeleton/MovementsPageSkeleton';
import { useFinanceShellVeil } from '../../../hooks/useFinanceShellVeil';
import { calendarDayKeyFromDate } from '../../../lib/financePreferences';
import { movementDate } from '../../../lib/period';
import { useMovementListFilters } from '../context/MovementListFiltersContext';
import {
    confirmExpenseCashOut,
    deleteExpense,
    movementFromFormDate,
    patchExpensesBatch,
    updateExpense
} from '../api/movements';
import { playExpenseMarkPaidSound } from '../../../app/uiSounds';
import { MovementBatchBar } from '../../../components/finance/MovementBatchBar';
import { ExpenseSplitsBanner } from '../components/ExpenseSplitsBanner';
import { ExpenseSplitsOutgoingModal } from '../components/ExpenseSplitsOutgoingModal';
import { ExpenseSplitModal } from '../components/ExpenseSplitModal';
import { CivilPeriodToolbar } from '../../../components/finance/CivilPeriodToolbar';
import { useMovementHeaderAdd } from '../hooks/useMovementHeaderAdd';
import { useMovementHeaderIcon } from '../hooks/useMovementHeaderIcon';
import { useOpenFinanceExpenseSyncHeader } from '../hooks/useOpenFinanceExpenseSyncHeader';
import { useOpenCreateFromNavigation } from '../hooks/useOpenCreateFromNavigation';
import {
    aggregateExpenseTotalsAllYears,
    aggregateExpenseTotalsCivilYear,
    buildExpenseTreemapBlocksAllYears,
    buildExpenseTreemapBlocksCivilYear
} from '../domain/expenseCivilYearTotals';
import {
    EXPENSE_COFRINHO_CATEGORY
} from '../domain/cofrinhoConstants';
import { filterCofrinhoSaidasListRows } from '../domain/cofrinhoInflowEvents';
import {
    buildCofrinhoSaidasExtratoMovements,
    filterCofrinhoSaidasExtratoForList,
    isCofrinhoApplicationExtratoRow
} from '../domain/cofrinhoSaidasExtrato';
import {
    aggregateCofrinhoCategoryTotalsFromFiltered,
    buildCofrinhoCashOutTreemapBlocks,
    type CofrinhoSaidasMetricsInput
} from '../domain/cofrinhoSaidasTotals';
import {
    civilMonthKey,
    expenseSummaryFromRows,
    expenseSummaryMomStates
} from '../domain/expenseSummaryStats';
import {
    EXPENSES_SUMMARY_COPY,
    expensesSummaryTitles
} from '../../../lib/movementSummaryCopy';
import { SummaryMomVariation } from '../../../components/finance/SummaryMomVariation';
import type { Account, ExpenseSplitSeed, FinanceData, Movement } from '../../../lib/types/finance';
import { useConfirm } from '../../../components/ui/confirm';
import { isCreditCardType } from '../../../lib/accounts';
import { shouldDeferCashOutForMonthlyFixedSeries } from '@motor/dinheiro/credit-installments.js';
import { expenseIndefiniteMonthlyRepeat } from '@motor/dinheiro/expense-list-period.js';
import { getExpenseListRowDisplayAmount } from '@motor/dinheiro/expense-list-display-amount.js';
import { expenseIdForSplitLookup } from '@motor/dinheiro/split-net.js';
import {
    expenseSplitOpenContextFromRow,
    type ExpenseSplitOpenContext
} from '../domain/expenseSplitUi';
import { useAuth } from '../../../app/AuthProvider';
import { isFinanceWebPresentationSaidasEnabled } from '../../presentation/financeWebPresentationFlags';
import { movementListPresentationEligible } from '../../presentation/presentationReadEligibility';
import { useFinancePresentationRead } from '../../presentation/useFinancePresentationRead';
import {
    flattenCanonicalExpenseLines,
    mergeExpenseFromStore,
    resolvePersistedExpenseForAction
} from '../../presentation/mapCanonicalLinesToMovement';
import { movementListFiltersAffectSummary } from '../../presentation/presentationListFilters';
import { applyMovementListFilters } from '../../presentation/applyMovementListFilters';
import { parseCanonicalMoneyString } from '../../presentation/parseCanonicalMoney';

function resolveExpenseForSplit(row: Movement, userExpenses: Movement[] | undefined): Movement {
    const baseId = expenseIdForSplitLookup(row);
    const stored = userExpenses?.find((e) => e.id === baseId);
    if (stored) return stored;
    if (baseId === row.id) return row;
    return { ...row, id: baseId };
}

export function SaidasPage() {
    const { data, error, refresh } = useFinanceData();
    const showSkeleton = useFinanceShellVeil('expenses');

    if (showSkeleton) {
        return (
            <MovementsPageSkeleton
                pageId="expenses-page"
                label="Carregando saídas"
                summaryGroup="expenses"
                summaryAriaLabel="Resumo de saídas"
                cardCount={4}
            />
        );
    }

    if (error || !data) {
        return (
            <section className="page active">
                <p role="alert">{error ?? 'Sem dados'}</p>
            </section>
        );
    }

    return <SaidasPageContent data={data} refresh={refresh} />;
}

function SaidasPageContent({ data, refresh }: { data: FinanceData; refresh: () => Promise<void> }) {
    const { confirm } = useConfirm();
    const { user } = useAuth();
    const saidasCanonicalFlag = isFinanceWebPresentationSaidasEnabled();
    const listFilters = useMovementListFilters();
    const { period, year, onPeriodChange, onYearChange } = useCivilPeriodState();
    const [modalOpen, setModalOpen] = useState(false);
    const [detailExpense, setDetailExpense] = useState<Movement | null>(null);
    const [editing, setEditing] = useState<Movement | null>(null);
    const [splitSeed, setSplitSeed] = useState<ExpenseSplitSeed | null>(null);
    const [splitModalOpen, setSplitModalOpen] = useState(false);
    const [splitExpense, setSplitExpense] = useState<Movement | null>(null);
    const [splitOpenContext, setSplitOpenContext] = useState<ExpenseSplitOpenContext | null>(null);
    const [selected, setSelected] = useState<Set<string>>(() => new Set());
    const [batchModalOpen, setBatchModalOpen] = useState(false);
    const [outgoingSplitsOpen, setOutgoingSplitsOpen] = useState(false);

    const currency = data?.userProfile?.currency ?? 'BRL';
    const userProfile = data?.userProfile ?? null;
    const pendingOutgoingCount = useMemo(() => {
        const outgoing = data?.expenseSplitRequests?.outgoing ?? [];
        return outgoing.filter((s) => s && String(s.status).toUpperCase() === 'PENDING').length;
    }, [data?.expenseSplitRequests?.outgoing]);
    const paymentStatus = useMemo(() => {
        const s = new Set<'paid' | 'unpaid'>();
        if (listFilters?.expensesStatus.paid) s.add('paid');
        if (listFilters?.expensesStatus.unpaid) s.add('unpaid');
        return s;
    }, [listFilters?.expensesStatus.paid, listFilters?.expensesStatus.unpaid]);

    const drawer = listFilters?.filters;
    const amountMin = drawer?.amountMin ? parseFloat(drawer.amountMin) : null;
    const amountMax = drawer?.amountMax ? parseFloat(drawer.amountMax) : null;

    usePeriodSyncedDrawerDates(
        period,
        year,
        drawer?.dateFrom ?? '',
        drawer?.dateTo ?? '',
        listFilters?.dateManual ?? false,
        (v) => listFilters?.setFilter('dateFrom', v),
        (v) => listFilters?.setFilter('dateTo', v),
        () => listFilters?.clearDateManual()
    );

    const cofrinhoCategoryFilter = (drawer?.category || '') === EXPENSE_COFRINHO_CATEGORY;

    const listCanonicalEligible = useMemo(
        () =>
            movementListPresentationEligible(period, {
                dateManual: listFilters?.dateManual,
                drawer: {
                    accountId: drawer?.accountId,
                    category: drawer?.category,
                    dateFrom: drawer?.dateFrom,
                    dateTo: drawer?.dateTo,
                    amountMin,
                    amountMax
                },
                searchQ: listFilters?.searchQ
            }),
        [period, listFilters?.dateManual, listFilters?.searchQ, drawer, amountMin, amountMax]
    );

    const presentationRead = useFinancePresentationRead(
        saidasCanonicalFlag && listCanonicalEligible,
        period,
        year
    );

    const legacyFiltered = useMemo(() => {
        if (!data) return [];
        const rows = filterExpensesInPeriod(data.userExpenses, data.userAccounts, period, year, {
            q: listFilters?.searchQ ?? '',
            paymentStatus,
            accountId: drawer?.accountId || undefined,
            category: drawer?.category || undefined,
            amountMin: Number.isFinite(amountMin) ? amountMin : null,
            amountMax: Number.isFinite(amountMax) ? amountMax : null,
            dateFrom: drawer?.dateFrom || undefined,
            dateTo: drawer?.dateTo || undefined
        });
        return filterCofrinhoSaidasListRows(
            rows,
            data.cofrinhoBuckets ?? [],
            data.cofrinhoApplications ?? [],
            cofrinhoCategoryFilter
        );
    }, [
        cofrinhoCategoryFilter,
        data,
        period,
        year,
        listFilters?.searchQ,
        paymentStatus,
        drawer,
        amountMin,
        amountMax
    ]);

    const filtered = useMemo(() => {
        if (
            !data ||
            !saidasCanonicalFlag ||
            !listCanonicalEligible ||
            !presentationRead.presentation ||
            presentationRead.error ||
            cofrinhoCategoryFilter
        ) {
            return legacyFiltered;
        }
        const lines = flattenCanonicalExpenseLines(presentationRead.presentation);
        const base = lines.map((line) => mergeExpenseFromStore(line, data));
        const listFilter = {
            q: listFilters?.searchQ ?? '',
            paymentStatus,
            accountId: drawer?.accountId || undefined,
            category: drawer?.category || undefined,
            amountMin: Number.isFinite(amountMin) ? amountMin : null,
            amountMax: Number.isFinite(amountMax) ? amountMax : null,
            dateFrom: drawer?.dateFrom || undefined,
            dateTo: drawer?.dateTo || undefined
        };
        const rows = applyMovementListFilters(base, listFilter);
        return filterCofrinhoSaidasListRows(
            rows,
            data.cofrinhoBuckets ?? [],
            data.cofrinhoApplications ?? [],
            false
        );
    }, [
        data,
        saidasCanonicalFlag,
        listCanonicalEligible,
        presentationRead.presentation,
        presentationRead.error,
        cofrinhoCategoryFilter,
        legacyFiltered,
        listFilters?.searchQ,
        paymentStatus,
        drawer,
        amountMin,
        amountMax
    ]);

    const accountLabelFn = useMemo(
        () => (id?: string) => (data ? accountName(data.userAccounts, id) : '—'),
        [data]
    );
    const accountById = useMemo(
        () => new Map((data?.userAccounts ?? []).map((a) => [a.id, a])),
        [data?.userAccounts]
    );

    const expenseDisplayDate = useCallback(
        (m: Movement) => {
            if (isExpenseInstallmentTableRow(m)) return expenseInstallmentRowDisplayDate(m);
            const acc = resolveExpenseMovementAccount(m, data?.userAccounts);
            return expenseRowDisplayDate(m, acc, period, year);
        },
        [data?.userAccounts, period, year]
    );

    const { sortKey, sortDir, toggleSort, sortRows } = useMovementSort<ExpenseSortKey>(
        filtered,
        'date',
        compareExpenseRows,
        EXPENSES_LEDGER_SORT_STORAGE_KEY,
        EXPENSE_SORT_KEYS
    );
    const sortedBase = useMemo(() => sortRows(accountLabelFn), [sortRows, accountLabelFn]);
    const { viewMode, setViewMode } = useExpensesLedgerViewMode();

    const listPeriod = useMemo(() => getPeriodDateBounds(period, year), [period, year]);

    const installmentListPeriod = useMemo(
        () => expenseInstallmentListPeriodForPills(period, listPeriod),
        [period, listPeriod]
    );

    const expenseMonthRingMode = useMemo(
        () => isExpenseInstallmentMonthRingMode(period, year),
        [period, year]
    );

    const sorted = useMemo(() => {
        if (!data || expenseMonthRingMode) return sortedBase;
        return expandInstallmentRowsForExpenseList(
            sortedBase,
            data.userAccounts,
            userProfile,
            installmentListPeriod
        );
    }, [sortedBase, data, expenseMonthRingMode, userProfile, installmentListPeriod]);

    const acceptedSplitsForDisplay = useMemo(
        () => acceptedOutgoingSplits(data?.expenseSplitRequests),
        [data?.expenseSplitRequests]
    );

    const ledgerSplit = useMemo(() => {
        const { essential, faturaLines, other, cofrinhos } = splitExpenseLedgerRows(sorted, accountById);
        const allExpenses = data?.userExpenses ?? null;
        const bundles = buildExpenseInvoiceBundles(
            faturaLines,
            accountById,
            accountLabelFn,
            (m) => {
                const d = expenseDisplayDate(m);
                return Number.isNaN(d.getTime()) ? '' : d.toISOString();
            },
            (m, acc) => getExpenseListRowDisplayAmount(m, acc, acceptedSplitsForDisplay, allExpenses),
            listPeriod.startDate,
            listPeriod.endDate,
            userProfile,
            allExpenses
        );
        const invoices = [...bundles.map((b) => b.summary)].sort((a, b) =>
            compareExpenseRows(a, b, sortKey, sortDir, accountLabelFn)
        );
        return { essential, other, faturaLines, bundles, invoices, cofrinhos };
    }, [
        sorted,
        accountById,
        accountLabelFn,
        expenseDisplayDate,
        sortKey,
        sortDir,
        data?.userExpenses,
        acceptedSplitsForDisplay,
        listPeriod.startDate,
        listPeriod.endDate,
        userProfile
    ]);

    const expensesLedgerControls = {
        sortKey,
        sortDir,
        onSelectSort: toggleSort,
        viewMode,
        onViewModeChange: setViewMode
    };

    const periodLabel = useMemo(() => {
        if (isAllYearsPeriod(period)) return 'Todos os anos';
        if (isCivilYearPeriod(period)) {
            return `${year} (ano inteiro)`;
        }
        const mi = monthIndexFromPeriod(period);
        return `${MONTH_NAMES[mi]} ${year} (${listPeriod.startDate.toLocaleDateString('pt-BR')} – ${listPeriod.endDate.toLocaleDateString('pt-BR')})`;
    }, [period, year, listPeriod]);

    const onYearScopeSelect = useCallback(() => {
        onPeriodChange(CIVIL_YEAR_PERIOD);
    }, [onPeriodChange]);
    const onAllYearsSelect = useCallback(() => onPeriodChange(ALL_YEARS_PERIOD), [onPeriodChange]);

    const statusFilterActive = Boolean(listFilters?.expensesStatus.paid || listFilters?.expensesStatus.unpaid);
    const listFilter = useMemo<ListFilter>(
        () => ({
            q: listFilters?.searchQ ?? '',
            paymentStatus,
            accountId: drawer?.accountId || undefined,
            category: drawer?.category || undefined,
            amountMin: Number.isFinite(amountMin) ? amountMin : null,
            amountMax: Number.isFinite(amountMax) ? amountMax : null,
            dateFrom: drawer?.dateFrom || undefined,
            dateTo: drawer?.dateTo || undefined
        }),
        [
            listFilters?.searchQ,
            paymentStatus,
            drawer?.accountId,
            drawer?.category,
            drawer?.dateFrom,
            drawer?.dateTo,
            amountMin,
            amountMax
        ]
    );

    const summarySplitOpts = useMemo(() => {
        const splits = acceptedOutgoingSplits(data?.expenseSplitRequests);
        return {
            splitRequests: splits,
            allUserExpenses: data?.userExpenses ?? null,
            monthKey: civilMonthKey(period, year) ?? ''
        };
    }, [data?.expenseSplitRequests, data?.userExpenses, period, year]);

    const cofrinhoSaidasMetrics = useMemo((): CofrinhoSaidasMetricsInput | null => {
        if (!data) return null;
        return {
            allExpenses: data.userExpenses,
            filtered,
            accounts: data.userAccounts,
            buckets: data.cofrinhoBuckets ?? [],
            applications: data.cofrinhoApplications ?? [],
            monthlyBalances: data.cofrinhoMonthlyBalances ?? [],
            tripPayloadOutflows: data.cofrinhoTripPayloadOutflows ?? [],
            period,
            civilYear: year,
            splitOpts: summarySplitOpts,
            accountFilterId: drawer?.accountId || undefined
        };
    }, [data, drawer?.accountId, filtered, period, summarySplitOpts, year]);

    const cofrinhoExtratoRows = useMemo(() => {
        if (!cofrinhoSaidasMetrics) return [];
        const raw = buildCofrinhoSaidasExtratoMovements(cofrinhoSaidasMetrics);
        return filterCofrinhoSaidasExtratoForList(raw, cofrinhoSaidasMetrics, listFilter);
    }, [cofrinhoSaidasMetrics, listFilter]);

    const sortedCofrinhoExtrato = useMemo(() => {
        const arr = [...cofrinhoExtratoRows];
        arr.sort((a, b) => compareExpenseRows(a, b, sortKey, sortDir, accountLabelFn));
        return arr;
    }, [cofrinhoExtratoRows, sortKey, sortDir, accountLabelFn]);

    const simpleListSource = cofrinhoCategoryFilter ? sortedCofrinhoExtrato : sorted;
    const pagination = useTablePagination(simpleListSource.length, MOVEMENT_LEDGER_PAGE_SIZE_KEY.expenses);
    const rows = simpleListSource.slice(pagination.start, pagination.end);

    const expenseSummary = useMemo(() => {
        if (!data || !statusFilterActive) return { showHint: true as const };
        if (cofrinhoCategoryFilter && cofrinhoSaidasMetrics) {
            return {
                showHint: false as const,
                ...aggregateCofrinhoCategoryTotalsFromFiltered(cofrinhoSaidasMetrics)
            };
        }
        if (isCivilYearPeriod(period)) {
            return {
                showHint: false as const,
                ...aggregateExpenseTotalsCivilYear(
                    data.userExpenses,
                    data.userAccounts,
                    year,
                    listFilter,
                    summarySplitOpts,
                    data.userProfile
                )
            };
        }
        if (isAllYearsPeriod(period)) {
            return {
                showHint: false as const,
                ...aggregateExpenseTotalsAllYears(
                    data.userExpenses,
                    data.userAccounts,
                    listFilter,
                    summarySplitOpts,
                    data.userProfile
                )
            };
        }
        const legacy = expenseSummaryFromRows(filtered, data.userAccounts, statusFilterActive, summarySplitOpts);
        if (
            saidasCanonicalFlag &&
            listCanonicalEligible &&
            presentationRead.presentation &&
            !presentationRead.error &&
            !cofrinhoCategoryFilter &&
            !movementListFiltersAffectSummary(listFilter)
        ) {
            const b = presentationRead.presentation.outflows.buckets;
            return {
                showHint: false as const,
                total: parseCanonicalMoneyString(presentationRead.presentation.outflows.summaryTotal.amount),
                essential: parseCanonicalMoneyString(b.fixed.amount),
                creditCard: parseCanonicalMoneyString(b.invoices.amount),
                other: parseCanonicalMoneyString(b.extras.amount)
            };
        }
        return legacy;
    }, [
        cofrinhoCategoryFilter,
        cofrinhoSaidasMetrics,
        data,
        filtered,
        listFilter,
        period,
        statusFilterActive,
        summarySplitOpts,
        year,
        saidasCanonicalFlag,
        listCanonicalEligible,
        presentationRead.presentation,
        presentationRead.error
    ]);

    const treemapBlocks = useMemo(() => {
        if (!data || !cofrinhoSaidasMetrics) return [];
        if (cofrinhoCategoryFilter) {
            return buildCofrinhoCashOutTreemapBlocks(cofrinhoSaidasMetrics);
        }
        let blocks: ReturnType<typeof buildExpenseTreemapBlocks>;
        if (isCivilYearPeriod(period)) {
            blocks = buildExpenseTreemapBlocksCivilYear(
                data.userExpenses,
                data.userAccounts,
                year,
                listFilter,
                summarySplitOpts,
                data.userProfile
            );
        } else if (isAllYearsPeriod(period)) {
            blocks = buildExpenseTreemapBlocksAllYears(
                data.userExpenses,
                data.userAccounts,
                listFilter,
                summarySplitOpts,
                data.userProfile
            );
        } else {
            blocks = buildExpenseTreemapBlocks(filtered, data.userAccounts, summarySplitOpts);
        }
        return blocks;
    }, [cofrinhoCategoryFilter, cofrinhoSaidasMetrics, data, period, year, filtered, listFilter, summarySplitOpts]);

    const expenseMom = useMemo(() => {
        if (!data || expenseSummary.showHint) {
            return {
                total: { kind: 'hidden' as const },
                essential: { kind: 'hidden' as const },
                creditCard: { kind: 'hidden' as const },
                other: { kind: 'hidden' as const }
            };
        }
        return expenseSummaryMomStates(
            data.userExpenses,
            data.userAccounts,
            period,
            year,
            expenseSummary,
            listFilter,
            summarySplitOpts
        );
    }, [data, expenseSummary, period, year, listFilter, summarySplitOpts]);
    const expenseTitles = expensesSummaryTitles();
    const expenseHint = EXPENSES_SUMMARY_COPY.filterRequiredHint;

    async function onDelete(m: Movement) {
        const ok = await confirm({
            title: 'Excluir esta saída?',
            message: 'O lançamento será removido permanentemente.',
            confirmLabel: 'Excluir',
            tone: 'danger'
        });
        if (!ok) return;
        await deleteExpense(m.id, { revision: m.revision });
        await refresh();
    }

    async function batchPatch(patch: { isPaid: boolean }) {
        const ids = [...selected];
        if (ids.length === 0) return;
        await patchExpensesBatch(ids, patch);
        setSelected(new Set());
        await refresh();
    }

    const [statusBusy, setStatusBusy] = useState<Set<string>>(() => new Set());
    const statusToggleBusy = useCallback((id: string) => statusBusy.has(id), [statusBusy]);

    const invoiceDisplayDateIso = useCallback(
        (m: Movement) => {
            const d = expenseDisplayDate(m);
            return Number.isNaN(d.getTime()) ? '' : d.toISOString();
        },
        [expenseDisplayDate]
    );

    const playMarkPaidWithMaybeInvoiceFanfare = useCallback(
        (baseExpense: Movement, payment: { isPaid?: boolean; periodKey?: string }) => {
            const accountId = String(baseExpense.accountId ?? '');
            const acc = resolveExpenseMovementAccount(baseExpense, data?.userAccounts);
            let invoiceCleared = false;
            if (acc && isCreditCardType(acc.type) && accountId) {
                const allExpenses = data?.userExpenses ?? null;
                const wasFull = expenseCreditCardInvoiceFullyPaid(
                    accountId,
                    ledgerSplit.faturaLines,
                    accountById,
                    invoiceDisplayDateIso,
                    userProfile,
                    allExpenses,
                    undefined,
                    listPeriod
                );
                if (!wasFull) {
                    const persisted =
                        allExpenses?.find((e) => e.id === baseExpense.id) ?? baseExpense;
                    const overrides = new Map([
                        [baseExpense.id, expenseAfterMarkPaid(persisted, payment)]
                    ]);
                    invoiceCleared = expenseCreditCardInvoiceFullyPaid(
                        accountId,
                        ledgerSplit.faturaLines,
                        accountById,
                        invoiceDisplayDateIso,
                        userProfile,
                        allExpenses,
                        overrides,
                        listPeriod
                    );
                }
            }
            playExpenseMarkPaidSound({ creditCardInvoiceCleared: invoiceCleared });
        },
        [
            accountById,
            data?.userAccounts,
            data?.userExpenses,
            invoiceDisplayDateIso,
            ledgerSplit.faturaLines,
            listPeriod,
            userProfile
        ]
    );

    const statusListPeriod = installmentListPeriod ?? listPeriod;

    const resolveStoredExpense = useCallback(
        (expense: Movement) => {
            const stored = data?.userExpenses?.find((e) => e.id === expense.id);
            return stored ?? expense;
        },
        [data?.userExpenses]
    );

    const onToggleStatus = useCallback(
        async (m: Movement) => {
            if (statusBusy.has(m.id)) return;
            if (isExpenseInvoiceRowId(m.id)) {
                const accountId = String(m.accountId ?? '').trim();
                const lines = (ledgerSplit.faturaLines ?? []).filter(
                    (line) => String(line.accountId ?? '') === accountId
                );
                if (!lines.length) return;
                const linePaid = (line: Movement) => {
                    if (isExpenseInstallmentTableRow(line)) {
                        return !!(line as ExpenseInstallmentTableRow).__instParcelPaid;
                    }
                    const acc = resolveExpenseMovementAccount(line, data?.userAccounts);
                    return expenseRowAppearsPaid(
                        line,
                        acc,
                        userProfile,
                        statusListPeriod,
                        undefined,
                        data?.userExpenses
                    );
                };
                const pending = lines.filter((line) => !linePaid(line));
                if (!pending.length) return;
                const ok = await confirm({
                    title: 'Pagar fatura?',
                    message: `Marcar as ${pending.length} compra${pending.length === 1 ? '' : 's'} desta fatura como pagas.`,
                    confirmLabel: 'Pagar fatura',
                    tone: 'accent'
                });
                if (!ok) return;
                setStatusBusy((prev) => new Set(prev).add(m.id));
                try {
                    for (const line of pending) {
                        const inst = line as ExpenseInstallmentTableRow;
                        const baseId = line.id.includes('::inst-')
                            ? line.id.split('::inst-')[0]!
                            : line.id;
                        const stored =
                            data?.userExpenses?.find((e) => e.id === baseId) ?? line;
                        const acc = resolveExpenseMovementAccount(stored, data?.userAccounts);
                        const due =
                            inst.__instDueDate ??
                            expenseDueInListPeriod(stored, acc, userProfile, statusListPeriod);
                        const key =
                            inst.__instPeriodKey ??
                            (due ? calendarDayKeyFromDate(due) : undefined);
                        if (!key) continue;
                        await confirmExpenseCashOut(baseId, key);
                    }
                    await refresh();
                } finally {
                    setStatusBusy((prev) => {
                        const next = new Set(prev);
                        next.delete(m.id);
                        return next;
                    });
                }
                return;
            }
            const baseExp =
                isExpenseInstallmentTableRow(m) && m.id.includes('::inst-')
                    ? data?.userExpenses?.find((e) => e.id === m.id.split('::inst-')[0]!) ?? m
                    : m;
            const acc = resolveExpenseMovementAccount(m, data?.userAccounts);
            const instPaid = isExpenseInstallmentTableRow(m)
                ? !!(m as ExpenseInstallmentTableRow).__instParcelPaid
                : null;
            const appearsPaid =
                instPaid != null
                    ? instPaid
                    : expenseRowAppearsPaid(
                          m,
                          acc,
                          userProfile,
                          statusListPeriod,
                          undefined,
                          data?.userExpenses
                      );

            const busyRowId = m.id;

            const withStatusBusy = async (work: () => Promise<void>) => {
                setStatusBusy((prev) => new Set(prev).add(busyRowId));
                try {
                    await work();
                } finally {
                    setStatusBusy((prev) => {
                        const next = new Set(prev);
                        next.delete(busyRowId);
                        return next;
                    });
                }
            };

            try {
                const persistCreditCardPeriod = async (
                    expense: Movement,
                    account: Account,
                    paidNow: boolean,
                    due?: Date,
                    periodKey?: string
                ) => {
                    const nParc = Math.max(
                        1,
                        parseInt(String(expense.installmentCount ?? '1'), 10) || 1
                    );
                    if (
                        !isCreditCardType(account.type) ||
                        !creditCardExpenseNeedsPeriodCashConfirm(expense, account, userProfile)
                    ) {
                        return false;
                    }
                    const resolvedDue =
                        due ??
                        expenseDueInListPeriod(expense, account, userProfile, statusListPeriod);
                    const key =
                        periodKey ??
                        (resolvedDue ? calendarDayKeyFromDate(resolvedDue) : undefined);
                    if (!resolvedDue || !key) {
                        window.alert(
                            'Não há parcela desta compra com vencimento neste período para marcar como paga.'
                        );
                        return true;
                    }
                    if (!paidNow) {
                        const label = resolvedDue.toLocaleDateString('pt-BR');
                        const ok = await confirm({
                            title: 'Confirmar pagamento da fatura?',
                            message: `Marcar a parcela com vencimento em ${label} como paga neste cartão.`,
                            confirmLabel: 'Confirmar',
                            tone: 'accent'
                        });
                        if (!ok) return true;
                        await withStatusBusy(async () => {
                            await confirmExpenseCashOut(expense.id, key);
                            await refresh();
                            playMarkPaidWithMaybeInvoiceFanfare(expense, { periodKey: key });
                        });
                        return true;
                    }
                    const removalKeys = cashOutRemovalKeysForDueDate(resolvedDue);
                    const nextJson = filterCashOutConfirmedAfterRemoval(expense, removalKeys);
                    await withStatusBusy(async () => {
                        await updateExpense(expense.id, {
                            description: String(expense.description ?? ''),
                            amount: Number(expense.amount) || 0,
                            accountId: String(expense.accountId ?? ''),
                            category: String(expense.category ?? ''),
                            subcategory: expense.subcategory ?? null,
                            date: movementFromFormDate(expense),
                            isPaid: nParc <= 1 ? false : expense.isPaid !== false,
                            installmentCount: nParc,
                            isFixed:
                                expense.isFixed === true ||
                                expense.isFixed === 'true' ||
                                expense.isFixed === 1,
                            cashOutConfirmedPeriods: nextJson,
                            cashOutPaidOn: removeCashOutPaidOnKeys(expense, removalKeys)
                        });
                        await refresh();
                    });
                    return true;
                };

                if (expenseIsImportedBankMovement(resolveStoredExpense(baseExp))) {
                    const bankExp = resolveStoredExpense(baseExp);
                    const baseAcc = resolveExpenseMovementAccount(bankExp, data?.userAccounts);
                    const toggleId = bankExp.id;
                    const paid = expenseRowAppearsPaid(
                        bankExp,
                        baseAcc,
                        userProfile,
                        statusListPeriod,
                        undefined,
                        data?.userExpenses
                    );
                    if (
                        !paid &&
                        expenseRowCanConfirmCashOut(bankExp, baseAcc, userProfile, statusListPeriod)
                    ) {
                        const key = expenseCashOutPeriodKey(
                            bankExp,
                            baseAcc,
                            userProfile,
                            statusListPeriod
                        );
                        const due = expenseDueInListPeriod(
                            bankExp,
                            baseAcc,
                            userProfile,
                            statusListPeriod
                        );
                        const label = (due ?? movementDate(bankExp)).toLocaleDateString('pt-BR');
                        const ok = await confirm({
                            title: 'Confirmar débito no saldo?',
                            message: `O valor será considerado debitado da conta no período de ${label}.`,
                            confirmLabel: 'Confirmar',
                            tone: 'accent'
                        });
                        if (!ok) return;
                        await withStatusBusy(async () => {
                            await confirmExpenseCashOut(toggleId, key);
                            await refresh();
                            playMarkPaidWithMaybeInvoiceFanfare(bankExp, { periodKey: key });
                        });
                        return;
                    }
                    await withStatusBusy(async () => {
                        await patchExpensesBatch([toggleId], { isPaid: !paid });
                        await refresh();
                        if (!paid) playMarkPaidWithMaybeInvoiceFanfare(bankExp, { isPaid: true });
                    });
                    return;
                }

                if (
                    isExpenseInstallmentTableRow(m) &&
                    m.id.includes('::inst-')
                ) {
                    const inst = m as ExpenseInstallmentTableRow;
                    const baseId = m.id.split('::inst-')[0]!;
                    const base = data?.userExpenses.find((e) => e.id === baseId) ?? m;
                    const baseAcc = resolveExpenseMovementAccount(base, data?.userAccounts);
                    const due = inst.__instDueDate;
                    const periodKey = inst.__instPeriodKey;
                    const nInst = Math.max(
                        1,
                        parseInt(String(base.installmentCount ?? '1'), 10) || 1
                    );
                    const bankParcelContract =
                        !!(baseAcc && !isCreditCardType(baseAcc.type) && nInst >= 2);
                    const instPeriod = due
                        ? { startDate: due, endDate: due }
                        : statusListPeriod;

                    if (!appearsPaid && due && periodKey) {
                        if (
                            bankParcelContract ||
                            expenseRowCanConfirmCashOut(base, baseAcc, userProfile, instPeriod)
                        ) {
                            const label = due.toLocaleDateString('pt-BR');
                            const ok = await confirm({
                                title: 'Confirmar débito no saldo?',
                                message: `Marcar a parcela de ${label} como paga.`,
                                confirmLabel: 'Confirmar',
                                tone: 'accent'
                            });
                            if (!ok) return;
                            await withStatusBusy(async () => {
                                await confirmExpenseCashOut(baseId, periodKey);
                                await refresh();
                                playMarkPaidWithMaybeInvoiceFanfare(base, { periodKey });
                            });
                            return;
                        }
                    }

                    if (appearsPaid && due && periodKey && bankParcelContract) {
                        const nextJson = filterCashOutConfirmedAfterRemoval(
                            base,
                            cashOutRemovalKeysForDueDate(due)
                        );
                        await withStatusBusy(async () => {
                            await updateExpense(baseId, {
                                description: String(base.description ?? ''),
                                amount: Number(base.amount) || 0,
                                accountId: String(base.accountId ?? ''),
                                category: String(base.category ?? ''),
                                subcategory: base.subcategory ?? null,
                                date: movementFromFormDate(base),
                                isPaid: base.isPaid !== false,
                                installmentCount: nInst,
                                isFixed:
                                    base.isFixed === true ||
                                    base.isFixed === 'true' ||
                                    base.isFixed === 1,
                                cashOutConfirmedPeriods: nextJson
                            });
                            await refresh();
                        });
                        return;
                    }

                    if (
                        baseAcc &&
                        (await persistCreditCardPeriod(
                            base,
                            baseAcc,
                            appearsPaid,
                            due,
                            periodKey
                        ))
                    ) {
                        return;
                    }
                    const nextIsPaid = !appearsPaid;
                    await withStatusBusy(async () => {
                        await patchExpensesBatch([baseId], { isPaid: nextIsPaid });
                        await refresh();
                        if (nextIsPaid) playMarkPaidWithMaybeInvoiceFanfare(base, { isPaid: true });
                    });
                    return;
                }

                if (!appearsPaid && acc && !isCreditCardType(acc.type)) {
                    const plan = planExpenseUnpaidCashOutToggle(
                        m,
                        acc,
                        userProfile,
                        statusListPeriod,
                        data?.userExpenses ?? null
                    );
                    if (plan?.kind === 'confirm') {
                        const stored =
                            data?.userExpenses?.find((e) => e.id === plan.expenseId) ??
                            resolveStoredExpense(m);
                        const label = plan.due.toLocaleDateString('pt-BR');
                        const ok = await confirm({
                            title: 'Confirmar débito no saldo?',
                            message: `O valor será considerado debitado da conta no período de ${label}.`,
                            confirmLabel: 'Confirmar',
                            tone: 'accent'
                        });
                        if (!ok) return;
                        await withStatusBusy(async () => {
                            await confirmExpenseCashOut(plan.expenseId, plan.periodKey);
                            await refresh();
                            playMarkPaidWithMaybeInvoiceFanfare(stored, {
                                periodKey: plan.periodKey
                            });
                        });
                        return;
                    }
                    if (plan?.kind === 'batch-is-paid') {
                        const stored =
                            data?.userExpenses?.find((e) => e.id === plan.expenseId) ??
                            resolveStoredExpense(m);
                        await withStatusBusy(async () => {
                            await patchExpensesBatch([plan.expenseId], { isPaid: true });
                            await refresh();
                            playMarkPaidWithMaybeInvoiceFanfare(stored, { isPaid: true });
                        });
                        return;
                    }
                }

                if (!appearsPaid && expenseRowCanConfirmCashOut(m, acc, userProfile, statusListPeriod)) {
                    const toggleId = resolveExpenseToggleExpenseId(m);
                    const stored =
                        data?.userExpenses?.find((e) => e.id === toggleId) ?? resolveStoredExpense(m);
                    const key = expenseCashOutPeriodKey(m, acc, userProfile, statusListPeriod);
                    const due = expenseDueInListPeriod(m, acc, userProfile, statusListPeriod);
                    const label = (due ?? movementDate(m)).toLocaleDateString('pt-BR');
                    const ok = await confirm({
                        title: 'Confirmar débito no saldo?',
                        message: `O valor será considerado debitado da conta no período de ${label}.`,
                        confirmLabel: 'Confirmar',
                        tone: 'accent'
                    });
                    if (!ok) return;
                    await withStatusBusy(async () => {
                        await confirmExpenseCashOut(toggleId, key);
                        await refresh();
                        playMarkPaidWithMaybeInvoiceFanfare(stored, { periodKey: key });
                    });
                    return;
                }

                if (
                    appearsPaid &&
                    acc &&
                    !isCreditCardType(acc.type) &&
                    (expenseIndefiniteMonthlyRepeat(m, acc) ||
                        shouldDeferCashOutForMonthlyFixedSeries(m, acc, userProfile))
                ) {
                    const due = expenseDueInListPeriod(m, acc, userProfile, statusListPeriod);
                    if (due) {
                        const nextJson = filterCashOutConfirmedAfterRemoval(
                            m,
                            cashOutRemovalKeysForDueDate(due)
                        );
                        await withStatusBusy(async () => {
                            await updateExpense(m.id, {
                                description: String(m.description ?? ''),
                                amount: Number(m.amount) || 0,
                                accountId: String(m.accountId ?? ''),
                                category: String(m.category ?? ''),
                                subcategory: m.subcategory ?? null,
                                date: String(m.date ?? '').slice(0, 10),
                                isPaid: false,
                                cashOutConfirmedPeriods: nextJson,
                                installmentCount: Math.max(
                                    1,
                                    parseInt(String(m.installmentCount ?? '1'), 10) || 1
                                ),
                                isFixed: m.isFixed === true
                            });
                            await refresh();
                        });
                        return;
                    }
                }

                const rowExpense = resolveStoredExpense(m);
                const rowAcc = resolveExpenseMovementAccount(rowExpense, data?.userAccounts);
                if (rowAcc && (await persistCreditCardPeriod(rowExpense, rowAcc, appearsPaid))) {
                    return;
                }

                const nParcRow = Math.max(
                    1,
                    parseInt(String(rowExpense.installmentCount ?? '1'), 10) || 1
                );
                const toggleDue =
                    rowAcc &&
                    (nParcRow >= 2 ||
                        creditCardExpenseNeedsPeriodCashConfirm(rowExpense, rowAcc, userProfile))
                        ? expenseDueInListPeriod(rowExpense, rowAcc, userProfile, statusListPeriod)
                        : null;
                if (!appearsPaid && toggleDue) {
                    const periodKey = calendarDayKeyFromDate(toggleDue);
                    const label = toggleDue.toLocaleDateString('pt-BR');
                    const ok = await confirm({
                        title: rowAcc && isCreditCardType(rowAcc.type)
                            ? 'Confirmar pagamento da fatura?'
                            : 'Confirmar débito no saldo?',
                        message: rowAcc && isCreditCardType(rowAcc.type)
                            ? `Marcar a parcela com vencimento em ${label} como paga neste cartão.`
                            : `Marcar a parcela de ${label} como paga.`,
                        confirmLabel: 'Confirmar',
                        tone: 'accent'
                    });
                    if (!ok) return;
                    await withStatusBusy(async () => {
                        await confirmExpenseCashOut(rowExpense.id, periodKey);
                        await refresh();
                        playMarkPaidWithMaybeInvoiceFanfare(rowExpense, { periodKey });
                    });
                    return;
                }

                const nextIsPaid = !appearsPaid;
                await withStatusBusy(async () => {
                    await patchExpensesBatch([m.id], { isPaid: nextIsPaid });
                    await refresh();
                    if (nextIsPaid) playMarkPaidWithMaybeInvoiceFanfare(m, { isPaid: true });
                });
            } catch (error) {
                console.error('Erro ao atualizar status da saída:', error);
                window.alert('Não foi possível atualizar o status. Tente novamente.');
            }
        },
        [
            accountById,
            confirm,
            data?.userAccounts,
            data?.userExpenses,
            userProfile,
            statusListPeriod,
            ledgerSplit.faturaLines,
            refresh,
            statusBusy,
            playMarkPaidWithMaybeInvoiceFanfare,
            resolveStoredExpense
        ]
    );

    const openAddModal = useCallback(() => {
        setEditing(null);
        setSplitSeed(null);
        setModalOpen(true);
    }, []);

    const resolveExpenseBaseRow = useCallback(
        (m: Movement) => {
            const id = m.id.includes('::inst-') ? m.id.split('::inst-')[0] : m.id;
            const row = id === m.id ? m : { ...m, id };
            if (!data) return row;
            return resolvePersistedExpenseForAction(row, data) ?? row;
        },
        [data]
    );

    const editingFromListRow = useCallback(
        (m: Movement) => {
            const base = resolveExpenseBaseRow(m);
            const from = String(m.seriesAccountFrom ?? '').trim();
            if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return base;
            return { ...base, seriesAccountFrom: from };
        },
        [resolveExpenseBaseRow]
    );

    const openExpenseView = useCallback(
        (m: Movement) => {
            if (isCofrinhoApplicationExtratoRow(m)) return;
            setDetailExpense(resolveExpenseBaseRow(m));
        },
        [resolveExpenseBaseRow]
    );

    const openExpenseSplit = useCallback(
        (m: Movement) => {
            if (!data?.userExpenses) return;
            setSplitOpenContext(expenseSplitOpenContextFromRow(m));
            setSplitExpense(resolveExpenseForSplit(m, data.userExpenses));
            setSplitModalOpen(true);
        },
        [data?.userExpenses]
    );

    const expenseStatusLabel = useCallback(
        (m: Movement) => {
            if (isExpenseInstallmentTableRow(m)) {
                return (m as ExpenseInstallmentTableRow).__instParcelPaid ? 'Pago' : 'Pendente';
            }
            const acc = resolveExpenseMovementAccount(m, data?.userAccounts);
            if (
                expenseRowAppearsPaid(
                    m,
                    acc,
                    userProfile,
                    installmentListPeriod ?? listPeriod,
                    undefined,
                    data?.userExpenses
                )
            ) {
                return 'Pago';
            }
            if (seriesMonthPaidOnHiddenContract(m, data?.userExpenses)) return 'Pago';
            return 'Pendente';
        },
        [data?.userAccounts, data?.userExpenses, userProfile, installmentListPeriod, listPeriod]
    );

    useMovementHeaderAdd('add-expense-btn', openAddModal);
    const syncMonthIndex = monthIndexFromPeriod(period);
    useOpenFinanceExpenseSyncHeader({
        period,
        year,
        monthIndex: syncMonthIndex,
        onSynced: refresh
    });
    const outgoingSplitsHeader = useMemo(() => {
        if (pendingOutgoingCount === 0) return null;
        return {
            id: 'expense-splits-outgoing-btn',
            icon: 'schedule_send',
            title: 'Pedidos de estorno aguardando resposta',
            badge: pendingOutgoingCount,
            onClick: () => setOutgoingSplitsOpen(true)
        };
    }, [pendingOutgoingCount]);
    useMovementHeaderIcon(outgoingSplitsHeader);
    useEffect(() => {
        if (pendingOutgoingCount === 0) setOutgoingSplitsOpen(false);
    }, [pendingOutgoingCount]);
    useOpenCreateFromNavigation(openAddModal);

    return (
        <section id="expenses-page" className="page active movements-page--modern movements-page--compact">
            <CivilPeriodToolbar
                period={period}
                year={year}
                onPeriodChange={onPeriodChange}
                onYearChange={onYearChange}
                accent="expenses"
                inMovementsToolbar
                onYearScopeSelect={onYearScopeSelect}
                onAllYearsSelect={onAllYearsSelect}
            />
            <ExpenseSplitsBanner
                onAcceptSplit={(seed) => {
                    setEditing(null);
                    setSplitSeed(seed);
                    setModalOpen(true);
                }}
            />
            <div className="movements-treemap-hero movements-treemap-hero--expenses">
            <MovementSummaryCardsGrid
                group="expenses"
                ariaLabel="Resumo de saídas"
                className="movements-treemap-hero__summary"
            >
                <MovementSummaryCard
                    cardId="expenses-summary-month"
                    tone="expense"
                    icon="calendar_month"
                    iconTooltip={false}
                    title={expenseTitles.month}
                    value={
                        expenseSummary.showHint ? (
                            <span className="card-metric-hint" title={expenseHint}>
                                —
                            </span>
                        ) : (
                            formatBRL(expenseSummary.total, currency)
                        )
                    }
                    description={EXPENSES_SUMMARY_COPY.month}
                    footer={
                        expenseSummary.showHint ? (
                            <span className="card-metric-hint">{expenseHint}</span>
                        ) : (
                            <SummaryMomVariation state={expenseMom.total} />
                        )
                    }
                />
                <MovementSummaryCard
                    cardId="expenses-summary-projection"
                    tone="expense"
                    icon="anchor"
                    iconTooltip={false}
                    title={expenseTitles.projection}
                    value={
                        expenseSummary.showHint ? (
                            <span className="card-metric-hint" title={expenseHint}>
                                —
                            </span>
                        ) : (
                            formatBRL(expenseSummary.essential, currency)
                        )
                    }
                    description={EXPENSES_SUMMARY_COPY.projection}
                    footer={
                        expenseSummary.showHint ? (
                            <span className="card-metric-hint">{expenseHint}</span>
                        ) : (
                            <SummaryMomVariation state={expenseMom.essential} />
                        )
                    }
                />
                <MovementSummaryCard
                    cardId="expenses-summary-top-cat"
                    tone="expense"
                    icon="credit_card"
                    iconTooltip={false}
                    title={expenseTitles.creditCard}
                    value={
                        expenseSummary.showHint ? (
                            <span className="card-metric-hint" title={expenseHint}>
                                —
                            </span>
                        ) : (
                            formatBRL(expenseSummary.creditCard, currency)
                        )
                    }
                    description={EXPENSES_SUMMARY_COPY.creditCardDefault}
                    footer={
                        expenseSummary.showHint ? (
                            <span className="card-metric-hint">{expenseHint}</span>
                        ) : (
                            <SummaryMomVariation state={expenseMom.creditCard} />
                        )
                    }
                />
                <MovementSummaryCard
                    cardId="expenses-summary-other"
                    tone="expense"
                    icon="account_balance_wallet"
                    iconTooltip={false}
                    title={expenseTitles.other}
                    value={
                        expenseSummary.showHint ? (
                            <span className="card-metric-hint" title={expenseHint}>
                                —
                            </span>
                        ) : (
                            formatBRL(expenseSummary.other, currency)
                        )
                    }
                    description={EXPENSES_SUMMARY_COPY.otherDefault}
                    footer={
                        expenseSummary.showHint ? (
                            <span className="card-metric-hint">{expenseHint}</span>
                        ) : (
                            <SummaryMomVariation state={expenseMom.other} />
                        )
                    }
                />
            </MovementSummaryCardsGrid>
                <div className="movements-treemap-hero__map" aria-label="Mapa de saídas por categoria">
                    <CategoryTreemap
                        containerId="expenses-treemap-container"
                        canvasId="expenses-spending-treemap-canvas"
                        blocks={treemapBlocks}
                        currency={currency}
                        palette={EXPENSE_TREEMAP_PALETTE}
                        periodLabel={periodLabel}
                        title="Mapa de Saídas"
                        emptyMessage="Nenhuma saída no período selecionado."
                        compact
                        capBlocks={cofrinhoCategoryFilter ? capCofrinhoTreemapBlocks : capTreemapBlocks}
                    />
                </div>
            </div>
            <MovementBatchBar
                count={selected.size}
                entityLabel="saída"
                onClear={() => setSelected(new Set())}
                onMarkPaid={() => void batchPatch({ isPaid: true })}
                onMarkUnpaid={() => void batchPatch({ isPaid: false })}
                onEditBatch={() => setBatchModalOpen(true)}
            />
            <div className="movements-extrato-panel movements-extrato-panel--expenses" aria-label="Extrato de saídas">
                <MovementListFilterRibbon
                    kind="expense"
                    tone="expenses"
                    mapStatus={{ paidLabel: 'Pago', unpaidLabel: 'Pendente' }}
                    expensesLedgerControls={expensesLedgerControls}
                />
            {viewMode === 'split' ? (
                <ExpensesTabbedLedger
                    essentialRows={ledgerSplit.essential}
                    otherRows={ledgerSplit.other}
                    cofrinhoRows={sortedCofrinhoExtrato}
                    invoiceRows={ledgerSplit.invoices}
                    invoiceBundles={ledgerSplit.bundles}
                    currency={currency}
                    expenseAccounts={data.userAccounts}
                    allExpenses={data.userExpenses}
                    acceptedSplits={acceptedOutgoingSplits(data.expenseSplitRequests)}
                    userProfile={userProfile}
                    listPeriod={installmentListPeriod ?? listPeriod}
                    expenseDisplayDate={expenseDisplayDate}
                    accountById={accountById}
                    accountLabel={(id) => accountName(data.userAccounts, id)}
                    statusLabel={expenseStatusLabel}
                    onToggleStatus={(m) => void onToggleStatus(m)}
                    statusToggleBusy={statusToggleBusy}
                    selectedIds={selected}
                    onToggleRow={(id) =>
                        setSelected((prev) => {
                            const next = new Set(prev);
                            if (next.has(id)) next.delete(id);
                            else next.add(id);
                            return next;
                        })
                    }
                    onSplit={openExpenseSplit}
                    onEdit={(m) => {
                        if (isCofrinhoApplicationExtratoRow(m)) return;
                        setSplitSeed(null);
                        setEditing(editingFromListRow(m));
                        setModalOpen(true);
                    }}
                    onView={openExpenseView}
                    onDelete={(m) => {
                        if (isCofrinhoApplicationExtratoRow(m)) return;
                        void onDelete(m);
                    }}
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={toggleSort}
                />
            ) : (
            <>
                <MovementsLedgerPanel
                    tone="expenses"
                    currency={currency}
                    total={expenseSummary.total}
                    footLabel="Soma das saídas"
                    pagination={
                        <TablePaginationBar
                            compact
                            page={pagination.page}
                            pageCount={pagination.pageCount}
                            total={simpleListSource.length}
                            pageSize={pagination.pageSize}
                            onPageSizeChange={pagination.setPageSize}
                            onPrev={pagination.prev}
                            onNext={pagination.next}
                        />
                    }
                >
                    <MovementsTable
                        idPrefix="expenses"
                        rows={rows}
                        currency={currency}
                        sessionUserId={user?.uid ?? userProfile?.id}
                        expenseAccounts={data.userAccounts}
                        allExpenses={data.userExpenses}
                        acceptedSplits={acceptedOutgoingSplits(data.expenseSplitRequests)}
                        userProfile={userProfile}
                        listPeriod={installmentListPeriod ?? listPeriod}
                        expenseDisplayDate={expenseDisplayDate}
                        accountLabel={(id) => accountName(data.userAccounts, id)}
                        statusLabel={expenseStatusLabel}
                        onToggleStatus={(m) => void onToggleStatus(m)}
                        statusToggleBusy={statusToggleBusy}
                        selectedIds={selected}
                        onToggleRow={(id) =>
                            setSelected((prev) => {
                                const next = new Set(prev);
                                if (next.has(id)) next.delete(id);
                                else next.add(id);
                                return next;
                            })
                        }
                        onTogglePage={(on) =>
                            setSelected((prev) => {
                                const next = new Set(prev);
                                for (const r of rows) {
                                    if (on) next.add(r.id);
                                    else next.delete(r.id);
                                }
                                return next;
                            })
                        }
                        onSplit={openExpenseSplit}
                        onEdit={(m) => {
                            if (isCofrinhoApplicationExtratoRow(m)) return;
                            setSplitSeed(null);
                            setEditing(editingFromListRow(m));
                            setModalOpen(true);
                        }}
                        onDelete={(m) => {
                            if (isCofrinhoApplicationExtratoRow(m)) return;
                            void onDelete(resolveExpenseBaseRow(m));
                        }}
                        onRowClick={openExpenseView}
                        rowClassName="expenses-detail-row"
                        sortKey={sortKey}
                        sortDir={sortDir}
                        onSort={(key) => toggleSort(key as ExpenseSortKey)}
                    />
                </MovementsLedgerPanel>
            </>
            )}
            </div>
            <ExpenseDetailModal
                open={detailExpense != null}
                expense={detailExpense}
                currency={currency}
                accountById={accountById}
                expenseAccounts={data.userAccounts}
                allExpenses={data.userExpenses}
                acceptedSplits={acceptedOutgoingSplits(data.expenseSplitRequests)}
                userProfile={userProfile}
                listPeriod={listPeriod}
                expenseDisplayDate={expenseDisplayDate}
                accountLabel={(id) => accountName(data.userAccounts, id)}
                statusLabel={(m) =>
                    expenseRowAppearsPaid(
                        m,
                        accountById.get(String(m.accountId)),
                        userProfile,
                        listPeriod,
                        undefined,
                        data.userExpenses
                    )
                        ? 'Pago'
                        : 'Pendente'
                }
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={toggleSort}
                onToggleStatus={(m) => void onToggleStatus(m)}
                statusToggleBusy={statusToggleBusy}
                onSplit={openExpenseSplit}
                onEdit={(m) => {
                    if (isCofrinhoApplicationExtratoRow(m)) return;
                    setSplitSeed(null);
                    setEditing(m);
                    setModalOpen(true);
                }}
                onDelete={(m) => {
                    if (isCofrinhoApplicationExtratoRow(m)) return;
                    void onDelete(m);
                }}
                onClose={() => setDetailExpense(null)}
            />
            <ExpenseFormModal
                open={modalOpen}
                editing={editing}
                accounts={data.userAccounts}
                allExpenses={data.userExpenses}
                ownerUserId={data.userProfile?.id}
                splitSeed={splitSeed}
                onClose={() => {
                    setModalOpen(false);
                    setSplitSeed(null);
                    setEditing(null);
                }}
                onSaved={refresh}
            />
            <ExpenseSplitModal
                open={splitModalOpen}
                expense={splitExpense}
                accounts={data.userAccounts}
                ownerUserId={data.userProfile?.id}
                outgoing={data.expenseSplitRequests?.outgoing ?? []}
                currency={currency}
                preferredScope={splitOpenContext?.scope}
                preferredInstallmentIndex={splitOpenContext?.installmentIndex}
                preferredPeriodKey={splitOpenContext?.periodKey}
                onClose={() => {
                    setSplitModalOpen(false);
                    setSplitExpense(null);
                    setSplitOpenContext(null);
                }}
                onSaved={refresh}
            />
            <ExpenseBatchModal
                open={batchModalOpen}
                count={selected.size}
                ids={[...selected]}
                accounts={data.userAccounts}
                ownerUserId={data.userProfile?.id}
                onClose={() => setBatchModalOpen(false)}
                onSaved={async () => {
                    setSelected(new Set());
                    await refresh();
                }}
            />
            <ExpenseSplitsOutgoingModal
                open={outgoingSplitsOpen}
                outgoing={data.expenseSplitRequests?.outgoing ?? []}
                currency={currency}
                onClose={() => setOutgoingSplitsOpen(false)}
                onChanged={refresh}
            />
        </section>
    );
}