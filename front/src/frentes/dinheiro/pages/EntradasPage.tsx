import { useCallback, useMemo, useState } from 'react';
import {
    ALL_YEARS_PERIOD,
    CIVIL_YEAR_PERIOD,
    isAllYearsPeriod,
    isCivilYearPeriod,
    monthIndexFromPeriod
} from '../../../lib/period';
import { MovementSummaryCard, MovementSummaryCardsGrid } from '../../../components/finance/MovementSummaryCard';
import { MovementsTable } from '../../../components/finance/MovementsTable';
import { GainFormModal } from '../../../components/finance/GainFormModal';
import { TablePaginationBar } from '../../../components/finance/TablePaginationBar';
import { CategoryTreemap } from '../../../components/finance/CategoryTreemap';
import { MovementListFilterRibbon } from '../../../components/finance/MovementListFilterRibbon';
import { useFinanceData } from '../../../app/FinanceDataProvider';
import { formatBRL } from '../../../lib/format';
import { getPeriodDateBounds, MONTH_NAMES } from '../../../lib/period';
import { useCivilPeriodState } from '../../../hooks/useCivilPeriodState';
import { accountName, type ListFilter } from '../../../lib/movementList';
import { filterGainsInPeriod, gainRowDisplayDate } from '../../../lib/filterGainsInPeriod';
import { isProjectedGainRow } from '@motor/dinheiro/gain-list-period.js';
import { isPersistedGainRow, resolveStoredGain } from '../domain/gainRowMutations';
import { createGain } from '../api/movements';
import { toLocalDateInputValue } from '../../../lib/period';
import { useGainsTreemapPalette } from '../../../lib/treemapAccentPalette';
import { buildGainTreemapBlocks } from '../../../lib/gainTreemap';
import { useTablePagination } from '../../../hooks/useTablePagination';
import { MOVEMENT_LEDGER_PAGE_SIZE_KEY } from '../../../lib/tablePagination';
import { MovementsPageSkeleton } from '../../../components/skeleton/MovementsPageSkeleton';
import { useFinanceShellVeil } from '../../../hooks/useFinanceShellVeil';
import { compareGainRows, useMovementSort, type GainSortKey } from '../../../hooks/useMovementSort';
import {
    GAIN_SORT_KEYS,
    GAINS_LEDGER_SORT_STORAGE_KEY
} from '../../../lib/movementLedgerStorage';
import { usePeriodSyncedDrawerDates } from '../../../hooks/usePeriodSyncedDrawerDates';
import { GainBatchModal } from '../../../components/finance/GainBatchModal';
import { useMovementListFilters } from '../context/MovementListFiltersContext';
import { deleteGain, patchGainsBatch } from '../api/movements';
import { useMovementStatusToggle } from '../../../hooks/useMovementStatusToggle';
import { MovementBatchBar } from '../../../components/finance/MovementBatchBar';
import { CivilPeriodToolbar } from '../../../components/finance/CivilPeriodToolbar';
import { useMovementHeaderAdd } from '../hooks/useMovementHeaderAdd';
import { useOpenCreateFromNavigation } from '../hooks/useOpenCreateFromNavigation';
import { gainSummaryFromRows, gainSummaryMomStates, gainSummaryMomWhenHint } from '../domain/gainSummaryStats';
import { GAINS_SUMMARY_COPY, gainsSummaryTitles } from '../../../lib/movementSummaryCopy';
import { SummaryMomVariation } from '../../../components/finance/SummaryMomVariation';
import type { Movement } from '../../../lib/types/finance';
import { useConfirm } from '../../../components/ui/confirm';
import { filterGainsAsIncome, gainCountsAsIncome } from '../domain/gainIncome';
import { MovementsLedgerPanel } from '../components/MovementsLedgerPanel';
import { useAuth } from '../../../app/AuthProvider';
import { isFinanceWebPresentationEntradasEnabled } from '../../presentation/financeWebPresentationFlags';
import { movementListPresentationEligible } from '../../presentation/presentationReadEligibility';
import { useFinancePresentationRead } from '../../presentation/useFinancePresentationRead';
import {
    mergeGainFromStore,
    resolvePersistedGainForAction
} from '../../presentation/mapCanonicalLinesToMovement';
import { movementListFiltersAffectSummary } from '../../presentation/presentationListFilters';
import { applyMovementListFilters } from '../../presentation/applyMovementListFilters';
import { parseCanonicalMoneyString } from '../../presentation/parseCanonicalMoney';

export function EntradasPage() {
    const { confirm } = useConfirm();
    const { user } = useAuth();
    const entradasCanonicalFlag = isFinanceWebPresentationEntradasEnabled();
    const { data, loading, error, refresh } = useFinanceData();
    const showSkeleton = useFinanceShellVeil('gains');
    const listFilters = useMovementListFilters();
    const { period, year, onPeriodChange, onYearChange } = useCivilPeriodState();
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<Movement | null>(null);
    const [createSeed, setCreateSeed] = useState<Movement | null>(null);
    const [selected, setSelected] = useState<Set<string>>(() => new Set());
    const [batchModalOpen, setBatchModalOpen] = useState(false);

    const currency = data?.userProfile?.currency ?? 'BRL';
    const treemapPalette = useGainsTreemapPalette();
    const paymentStatus = useMemo(() => {
        const s = new Set<'paid' | 'unpaid'>();
        if (listFilters?.gainsStatus.paid) s.add('paid');
        if (listFilters?.gainsStatus.unpaid) s.add('unpaid');
        return s;
    }, [listFilters?.gainsStatus.paid, listFilters?.gainsStatus.unpaid]);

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

    const listCanonicalEligible = useMemo(
        () =>
            movementListPresentationEligible(period, {
                dateManual: listFilters?.dateManual,
                drawer,
                searchQ: listFilters?.searchQ
            }),
        [period, listFilters?.dateManual, listFilters?.searchQ, drawer]
    );

    const presentationRead = useFinancePresentationRead(
        entradasCanonicalFlag && listCanonicalEligible,
        period,
        year
    );

    const legacyInPeriod = useMemo(() => {
        if (!data) return [];
        return filterGainsInPeriod(data.userGains, period, year, listFilter, {
            expenses: data.userExpenses,
            accounts: data.userAccounts,
            outgoingSplits: data.expenseSplitRequests?.outgoing
        });
    }, [data, period, year, listFilter]);

    const inPeriod = useMemo(() => {
        if (
            !data ||
            !entradasCanonicalFlag ||
            !listCanonicalEligible ||
            !presentationRead.presentation ||
            presentationRead.error
        ) {
            return legacyInPeriod;
        }
        const base = presentationRead.presentation.income.ledger.display.map((line) =>
            mergeGainFromStore(line, data)
        );
        return applyMovementListFilters(base, listFilter);
    }, [
        data,
        entradasCanonicalFlag,
        listCanonicalEligible,
        presentationRead.presentation,
        presentationRead.error,
        legacyInPeriod,
        listFilter
    ]);

    const displayRows = useMemo(() => {
        return inPeriod.filter(
            (m) => gainCountsAsIncome(m) || Boolean((m as Movement & { __syntheticExpectedSplit?: boolean }).__syntheticExpectedSplit)
        );
    }, [inPeriod]);

    const filtered = useMemo(() => filterGainsAsIncome(inPeriod), [inPeriod]);

    const accountLabelFn = useMemo(
        () => (id?: string) => (data ? accountName(data.userAccounts, id) : '—'),
        [data]
    );

    const { sortKey, sortDir, toggleSort, sortRows } = useMovementSort<GainSortKey>(
        displayRows,
        'date',
        compareGainRows,
        GAINS_LEDGER_SORT_STORAGE_KEY,
        GAIN_SORT_KEYS
    );
    const sorted = useMemo(() => sortRows(accountLabelFn), [sortRows, accountLabelFn]);

    const pagination = useTablePagination(sorted.length, MOVEMENT_LEDGER_PAGE_SIZE_KEY.gains);
    const rows = sorted.slice(pagination.start, pagination.end);

    const gainsLedgerControls = {
        sortKey,
        sortDir,
        onSelectSort: toggleSort
    };

    const periodLabel = useMemo(() => {
        if (isAllYearsPeriod(period)) return 'Todos os anos';
        if (isCivilYearPeriod(period)) {
            return `${year} (ano inteiro)`;
        }
        const mi = monthIndexFromPeriod(period);
        const { startDate, endDate } = getPeriodDateBounds(period, year);
        if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
            return `${MONTH_NAMES[mi]} ${year}`;
        }
        return `${MONTH_NAMES[mi]} ${year} (${startDate.toLocaleDateString('pt-BR')} – ${endDate.toLocaleDateString('pt-BR')})`;
    }, [period, year]);

    const onYearScopeSelect = useCallback(() => {
        onPeriodChange(CIVIL_YEAR_PERIOD);
    }, [onPeriodChange]);
    const onAllYearsSelect = useCallback(() => onPeriodChange(ALL_YEARS_PERIOD), [onPeriodChange]);

    const treemapBlocks = useMemo(() => buildGainTreemapBlocks(filtered), [filtered]);

    const statusFilterActive = Boolean(listFilters?.gainsStatus.paid || listFilters?.gainsStatus.unpaid);
    const gainSummary = useMemo(() => {
        const legacy = gainSummaryFromRows(filtered, statusFilterActive);
        if (
            !entradasCanonicalFlag ||
            !listCanonicalEligible ||
            !presentationRead.presentation ||
            presentationRead.error ||
            movementListFiltersAffectSummary(listFilter)
        ) {
            return legacy;
        }
        const pres = presentationRead.presentation;
        return {
            ...legacy,
            showHint: false as const,
            total: parseCanonicalMoneyString(pres.income.total.amount),
            fixed: parseCanonicalMoneyString(pres.income.fixed.amount),
            extra: parseCanonicalMoneyString(pres.income.extra.amount)
        };
    }, [
        filtered,
        statusFilterActive,
        listFilter,
        entradasCanonicalFlag,
        listCanonicalEligible,
        presentationRead.presentation,
        presentationRead.error
    ]);
    const gainMom = useMemo(() => {
        if (!data || gainSummary.showHint) return gainSummaryMomWhenHint();
        return gainSummaryMomStates(data, period, year, gainSummary, listFilter);
    }, [data, gainSummary, period, year, listFilter]);
    const gainTitles = gainsSummaryTitles();
    const gainHint = GAINS_SUMMARY_COPY.filterRequiredHint;

    const closeGainModal = useCallback(() => {
        setModalOpen(false);
        setEditing(null);
        setCreateSeed(null);
    }, []);

    async function onDelete(m: Movement) {
        if (!isPersistedGainRow(m)) return;
        const ok = await confirm({
            title: 'Excluir esta entrada?',
            message: 'O lançamento será removido permanentemente.',
            confirmLabel: 'Excluir',
            tone: 'danger'
        });
        if (!ok) return;
        await deleteGain(m.id, { revision: m.revision });
        await refresh();
    }

    async function batchPatch(patch: { isPaid: boolean }) {
        const ids = [...selected].filter((id) => {
            const row = sorted.find((r) => r.id === id);
            return row && isPersistedGainRow(row);
        });
        if (ids.length === 0) return;
        await patchGainsBatch(ids, patch);
        setSelected(new Set());
        await refresh();
    }

    const patchGainPaid = useCallback(
        (id: string, isPaid: boolean) => patchGainsBatch([id], { isPaid }),
        []
    );
    const { onToggleStatus, statusToggleBusy } = useMovementStatusToggle(patchGainPaid, refresh);

    const onGainToggleStatus = useCallback(
        async (m: Movement) => {
            if (!isProjectedGainRow(m)) {
                await onToggleStatus(m);
                return;
            }
            const d = gainRowDisplayDate(m, period, year);
            await createGain({
                description: String(m.description ?? '').trim(),
                amount: Number(m.amount) || 0,
                accountId: String(m.accountId ?? ''),
                category: String(m.category ?? ''),
                subcategory: m.subcategory ?? null,
                date: toLocalDateInputValue(d),
                isPaid: true
            });
            await refresh();
        },
        [onToggleStatus, period, year, refresh]
    );

    const openAddModal = useCallback(() => {
        setEditing(null);
        setCreateSeed(null);
        setModalOpen(true);
    }, []);

    const onGainEdit = useCallback(
        (m: Movement) => {
            if (!data) return;
            if (isProjectedGainRow(m)) {
                setEditing(null);
                setCreateSeed(m);
                setModalOpen(true);
                return;
            }
            if (!isPersistedGainRow(m)) return;
            setCreateSeed(null);
            const persisted = resolvePersistedGainForAction(m, data);
            if (!persisted) return;
            setEditing(resolveStoredGain(data, persisted));
            setModalOpen(true);
        },
        [data]
    );
    useMovementHeaderAdd('add-gain-btn', openAddModal);
    useOpenCreateFromNavigation(openAddModal);

    if (showSkeleton) {
        return (
            <MovementsPageSkeleton
                pageId="gains-page"
                label="Carregando entradas"
                summaryGroup="gains"
                summaryAriaLabel="Resumo de entradas"
                cardCount={3}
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

    return (
        <section id="gains-page" className="page active movements-page--modern movements-page--compact">
            <CivilPeriodToolbar
                period={period}
                year={year}
                onPeriodChange={onPeriodChange}
                onYearChange={onYearChange}
                accent="gains"
                inMovementsToolbar
                onYearScopeSelect={onYearScopeSelect}
                onAllYearsSelect={onAllYearsSelect}
            />
            <div className="movements-treemap-hero movements-treemap-hero--gains">
                <MovementSummaryCardsGrid
                    group="gains"
                    ariaLabel="Resumo de entradas"
                    className="movements-treemap-hero__summary"
                >
                    <MovementSummaryCard
                        cardId="gains-summary-total"
                        tone="income"
                        icon="event_available"
                        title={gainTitles.total}
                        value={
                            gainSummary.showHint ? (
                                <span className="card-metric-hint" title={gainHint}>
                                    —
                                </span>
                            ) : (
                                formatBRL(gainSummary.total, currency)
                            )
                        }
                        iconTooltip={false}
                        footer={
                            gainSummary.showHint ? (
                                <span className="card-metric-hint">{gainHint}</span>
                            ) : (
                                <SummaryMomVariation state={gainMom.total} />
                            )
                        }
                    />
                    <MovementSummaryCard
                        cardId="gains-summary-fixed"
                        tone="income"
                        icon="work"
                        title={gainTitles.fixed}
                        description={GAINS_SUMMARY_COPY.fixed}
                        value={
                            gainSummary.showHint ? (
                                <span className="card-metric-hint" title={gainHint}>
                                    —
                                </span>
                            ) : (
                                formatBRL(gainSummary.fixed, currency)
                            )
                        }
                        iconTooltip={false}
                        footer={
                            gainSummary.showHint ? (
                                <span className="card-metric-hint">{gainHint}</span>
                            ) : (
                                <SummaryMomVariation state={gainMom.fixed} />
                            )
                        }
                    />
                    <MovementSummaryCard
                        cardId="gains-summary-extra"
                        tone="income"
                        icon="trending_up"
                        title={gainTitles.extra}
                        description={GAINS_SUMMARY_COPY.extra}
                        value={
                            gainSummary.showHint ? (
                                <span className="card-metric-hint" title={gainHint}>
                                    —
                                </span>
                            ) : (
                                formatBRL(gainSummary.extra, currency)
                            )
                        }
                        iconTooltip={false}
                        footer={
                            gainSummary.showHint ? (
                                <span className="card-metric-hint">{gainHint}</span>
                            ) : (
                                <SummaryMomVariation state={gainMom.extra} />
                            )
                        }
                    />
                </MovementSummaryCardsGrid>
                <div className="movements-treemap-hero__map" aria-label="Mapa de entradas por categoria">
                    <CategoryTreemap
                        containerId="gains-treemap-container"
                        canvasId="gains-income-treemap-canvas"
                        blocks={treemapBlocks}
                        currency={currency}
                        palette={treemapPalette}
                        periodLabel={periodLabel}
                        title="Mapa de Entradas"
                        emptyMessage="Nenhuma entrada no período selecionado."
                        compact
                    />
                </div>
            </div>
            <MovementBatchBar
                count={selected.size}
                entityLabel="entrada"
                onClear={() => setSelected(new Set())}
                onMarkReceived={() => void batchPatch({ isPaid: true })}
                onMarkPending={() => void batchPatch({ isPaid: false })}
                onEditBatch={() => setBatchModalOpen(true)}
            />
            <div className="movements-extrato-panel movements-extrato-panel--gains" aria-label="Extrato de entradas">
                <MovementListFilterRibbon
                    kind="gain"
                    tone="gains"
                    mapStatus={{ paidLabel: 'Recebido', unpaidLabel: 'Pendente' }}
                    gainsLedgerControls={gainsLedgerControls}
                />
            <>
                <MovementsLedgerPanel
                    tone="gains"
                    currency={currency}
                    total={gainSummary.total}
                    footLabel="Soma das entradas"
                    pagination={
                        <TablePaginationBar
                            compact
                            page={pagination.page}
                            pageCount={pagination.pageCount}
                            total={sorted.length}
                            pageSize={pagination.pageSize}
                            onPageSizeChange={pagination.setPageSize}
                            onPrev={pagination.prev}
                            onNext={pagination.next}
                        />
                    }
                >
                    <MovementsTable
                        idPrefix="gains"
                        rows={rows}
                        currency={currency}
                        sessionUserId={user?.uid ?? data.userProfile?.id}
                        accountLabel={(id) => accountName(data.userAccounts, id)}
                        statusLabel={(m) => (m.isPaid === false ? 'Pendente' : 'Recebido')}
                        onToggleStatus={(m) => void onGainToggleStatus(m)}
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
                        allowGainRowEdit={(m) => isPersistedGainRow(m) || isProjectedGainRow(m)}
                        allowGainRowDelete={isPersistedGainRow}
                        onEdit={onGainEdit}
                        onDelete={(m) => void onDelete(m)}
                        sortKey={sortKey === 'received' ? 'status' : sortKey}
                        sortDir={sortDir}
                        onSort={(key) =>
                            toggleSort((key === 'status' ? 'received' : key) as GainSortKey)
                        }
                    />
                </MovementsLedgerPanel>
            </>
            </div>
            <GainFormModal
                open={modalOpen}
                editing={editing}
                createSeed={createSeed}
                accounts={data.userAccounts}
                allGains={data.userGains}
                period={period}
                civilYear={year}
                onClose={closeGainModal}
                onSaved={async () => {
                    closeGainModal();
                    await refresh();
                }}
            />
            <GainBatchModal
                open={batchModalOpen}
                count={selected.size}
                ids={[...selected]}
                accounts={data.userAccounts}
                onClose={() => setBatchModalOpen(false)}
                onSaved={async () => {
                    setSelected(new Set());
                    await refresh();
                }}
            />
        </section>
    );
}