import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { useFinanceData } from '../../../app/FinanceDataProvider';
import { ExpenseDetailModal } from '../../../components/finance/ExpenseDetailModal';
import { ExpenseFormModal } from '../../../components/finance/ExpenseFormModal';
import { GainFormModal } from '../../../components/finance/GainFormModal';
import { confirmExpenseCashOut } from '../../dinheiro/api/movements';
import { playPingSound } from '../../../app/uiSounds';
import type { Account, FinanceData, Movement, SplitBundle, UserProfile } from '../../../lib/types/finance';
import { expenseRowDisplayDate } from '../../../lib/filterExpensesInPeriod';
import { accountName } from '../../../lib/movementList';
import { expenseRowAppearsPaid } from '../../../lib/expenseRowCashOut';
import { resolveExpenseMovementAccount } from '../../../lib/expenseMovementAccount';
import { getPeriodDateBounds, periodFromMonthIndex } from '../../../lib/period';
import { isCofrinhoApplicationExtratoRow } from '../../dinheiro/domain/cofrinhoSaidasExtrato';
import {
    isExpenseInstallmentTableRow,
    type ExpenseInstallmentTableRow
} from '../../dinheiro/domain/expenseInstallmentTableRows';
import { acceptedOutgoingSplits } from '../domain/splitRequestsForBalance';
import { buildMonthLedgerItems, buildYearLedgerItems } from '../domain/monthLedger';
import {
    enrichLedgerExtratoItems,
    enrichLedgerExtratoItemsForYear,
    ledgerListPeriod,
    type EnrichedLedgerItem
} from '../domain/ledgerExtratoEnrichment';
import { enrichLedgerItems, type LedgerVisualBucket } from '../domain/ledgerItemVisual';
import { LedgerBucketFilter, useLedgerBucketFilter } from './LedgerBucketFilter';
import { LedgerExtratoDayBalanceLine } from './LedgerExtratoDayBalanceLine';
import { LedgerExtratoRow } from './LedgerExtratoRow';
import {
    ledgerItemIsEditable,
    resolveMovementFromLedgerItem
} from '../domain/ledgerOpenMovement';

type Props = {
    data: FinanceData;
    year: number;
    monthIndex: number;
    /** Dia ativo no calendário (só filtra o extrato com `scope === 'day'`). */
    selectedDay: number | null;
    scope: 'day' | 'month';
    onScopeChange: (scope: 'day' | 'month') => void;
    expenses: Movement[];
    gains: Movement[];
    accounts: Account[];
    currency: string;
    userProfile?: UserProfile | null;
    splitBundle?: SplitBundle;
    /** Dentro da Carteira (sem coluna fixa do painel). */
    embedded?: boolean;
    /** Extrato do ano civil inteiro (clique no ano na toolbar). */
    civilYearScope?: boolean;
    period?: string;
    civilYear?: number;
};

function countByBucket(items: Array<{ bucket: LedgerVisualBucket }>) {
    const counts: Partial<Record<LedgerVisualBucket, number>> = {};
    for (const it of items) {
        counts[it.bucket] = (counts[it.bucket] ?? 0) + 1;
    }
    return counts;
}

export function DashboardMonthLedger({
    data,
    year,
    monthIndex,
    selectedDay,
    scope,
    onScopeChange,
    expenses,
    gains,
    accounts,
    currency,
    userProfile = null,
    splitBundle,
    embedded = false,
    civilYearScope = false,
    period: periodProp,
    civilYear: civilYearProp
}: Props) {
    const { refresh } = useFinanceData();
    const [confirmBusy, setConfirmBusy] = useState<string | null>(null);
    const [editingGain, setEditingGain] = useState<Movement | null>(null);
    const [editingExpense, setEditingExpense] = useState<Movement | null>(null);
    const [detailExpense, setDetailExpense] = useState<Movement | null>(null);
    const [gainModalOpen, setGainModalOpen] = useState(false);
    const [expenseModalOpen, setExpenseModalOpen] = useState(false);
    const ledgerPeriod = periodProp ?? periodFromMonthIndex(monthIndex);
    const ledgerCivilYear = civilYearProp ?? year;
    const filterDay = scope === 'day' ? selectedDay : null;
    const { hidden, toggle, showAll } = useLedgerBucketFilter();
    const [pendingPayOnly, setPendingPayOnly] = useState(false);
    const dayDetailOptions = useMemo(
        () => ({
            extrato: true as const,
            splitRequests: acceptedOutgoingSplits(splitBundle)
        }),
        [splitBundle]
    );

    const baseItems = useMemo(() => {
        try {
            const raw = civilYearScope
                ? buildYearLedgerItems(expenses, gains, accounts, year, undefined, dayDetailOptions)
                : buildMonthLedgerItems(
                      expenses,
                      gains,
                      accounts,
                      year,
                      monthIndex,
                      filterDay,
                      dayDetailOptions
                  );
            return enrichLedgerItems(raw, expenses, gains, accounts);
        } catch (err) {
            console.error('DashboardMonthLedger baseItems', err);
            return [];
        }
    }, [expenses, gains, accounts, year, monthIndex, filterDay, civilYearScope, dayDetailOptions]);

    const items = useMemo((): EnrichedLedgerItem[] => {
        try {
            return civilYearScope
                ? enrichLedgerExtratoItemsForYear({
                      items: baseItems,
                      expenses,
                      gains,
                      accounts,
                      userProfile,
                      splitBundle,
                      year
                  })
                : enrichLedgerExtratoItems({
                      items: baseItems,
                      expenses,
                      gains,
                      accounts,
                      userProfile,
                      splitBundle,
                      year,
                      monthIndex,
                      filterDay
                  });
        } catch (err) {
            console.error('DashboardMonthLedger items', err);
            return baseItems.map((it) => ({ ...it, cashOutPaySlot: 'none' as const }));
        }
    }, [baseItems, expenses, gains, accounts, userProfile, splitBundle, year, monthIndex, filterDay, civilYearScope]);

    const accountById = useMemo(
        () => new Map(accounts.map((a) => [String(a.id), a])),
        [accounts]
    );

    const listPeriod = useMemo(() => {
        if (civilYearScope) return getPeriodDateBounds(ledgerPeriod, ledgerCivilYear);
        return ledgerListPeriod(year, monthIndex, filterDay);
    }, [civilYearScope, ledgerPeriod, ledgerCivilYear, year, monthIndex, filterDay]);

    const resolveExpenseBaseRow = useCallback(
        (m: Movement) => {
            const id = m.id.includes('::inst-') ? m.id.split('::inst-')[0] : m.id;
            return expenses.find((e) => e.id === id) ?? m;
        },
        [expenses]
    );

    const expenseStatusLabel = useCallback(
        (m: Movement) => {
            if (isExpenseInstallmentTableRow(m)) {
                return (m as ExpenseInstallmentTableRow).__instParcelPaid ? 'Pago' : 'Pendente';
            }
            const acc = resolveExpenseMovementAccount(m, accounts);
            return expenseRowAppearsPaid(m, acc, userProfile, listPeriod, undefined, expenses)
                ? 'Pago'
                : 'Pendente';
        },
        [accounts, userProfile, listPeriod, expenses]
    );

    const onOpenLedgerItem = useCallback(
        (it: EnrichedLedgerItem) => {
            const movement = resolveMovementFromLedgerItem(it, expenses, gains);
            if (!movement) return;
            if (it.kind === 'gain') {
                setEditingGain(movement);
                setGainModalOpen(true);
                return;
            }
            if (it.kind === 'expense') {
                if (isCofrinhoApplicationExtratoRow(movement)) return;
                setDetailExpense(resolveExpenseBaseRow(movement));
            }
        },
        [expenses, gains, resolveExpenseBaseRow]
    );

    const onConfirmCashOut = useCallback(
        async (
            expenseId: string,
            periodKey: string,
            batch?: { expenseId: string; periodKey: string }[]
        ) => {
            const targets = batch?.length ? batch : [{ expenseId, periodKey }];
            const busyKey = batch?.length
                ? `batch:${targets.map((t) => `${t.expenseId}:${t.periodKey}`).join('|')}`
                : `${expenseId}:${periodKey}`;
            if (confirmBusy === busyKey) return;
            setConfirmBusy(busyKey);
            try {
                for (const t of targets) {
                    await confirmExpenseCashOut(t.expenseId, t.periodKey);
                }
                await refresh();
                playPingSound();
            } catch (err) {
                console.error('confirmExpenseCashOut', err);
                const msg = err instanceof Error ? err.message : 'Não foi possível confirmar o pagamento.';
                window.alert(msg);
            } finally {
                setConfirmBusy(null);
            }
        },
        [confirmBusy, refresh]
    );

    const pendingCashOutCount = useMemo(
        () => items.filter((it) => it.cashOutPaySlot === 'todo').length,
        [items]
    );

    const bucketCounts = useMemo(() => countByBucket(items), [items]);
    const visible = useMemo(() => {
        let base = hidden.size === 0 ? items : items.filter((it) => !hidden.has(it.bucket));
        if (pendingPayOnly) {
            base = base.filter((it) => it.cashOutPaySlot === 'todo');
        }
        return [...base].sort((a, b) => {
            const aP = a.cashOutPaySlot === 'todo' ? 1 : 0;
            const bP = b.cashOutPaySlot === 'todo' ? 1 : 0;
            if (aP !== bP) return bP - aP;
            const am = a.monthIndex ?? 0;
            const bm = b.monthIndex ?? 0;
            if (am !== bm) return bm - am;
            if (a.day !== b.day) return b.day - a.day;
            return b.amount - a.amount;
        });
    }, [items, hidden, pendingPayOnly]);

    const showDaySaldoInHeader =
        scope === 'day' && selectedDay != null && !civilYearScope && visible.length > 0;

    useEffect(() => {
        showAll();
        setPendingPayOnly(false);
    }, [scope, filterDay, year, monthIndex, showAll]);

    const shellClass = embedded
        ? 'wallet-embedded-ledger'
        : 'dashboard-tri-col dashboard-tri-col--ledger';
    const headClass = embedded ? 'wallet-embedded-ledger__head' : 'dashboard-tri-col__head';
    const titleClass = embedded ? 'wallet-embedded-ledger__title' : 'dashboard-tri-col__title';
    const scrollClass = embedded
        ? 'wallet-embedded-ledger__scroll dashboard-tri-col__scroll dashboard-month-ledger__list-wrap'
        : 'dashboard-tri-col__scroll dashboard-month-ledger__list-wrap';

    return (
        <section className={shellClass} aria-label={civilYearScope ? 'Extrato do ano' : 'Extrato do mês'}>
            <header className={headClass}>
                <div className="dashboard-month-ledger__head-main">
                    <div className="dashboard-month-ledger__title-row">
                        <h2 className={titleClass}>
                            <MaterialIcon name="receipt_long" variant="app" opticalSize={18} aria-hidden />
                            Extrato
                        </h2>
                        {pendingCashOutCount > 0 ? (
                            <button
                                type="button"
                                className={`dashboard-month-ledger__pending-badge${
                                    pendingPayOnly ? ' is-active' : ''
                                }`}
                                title={
                                    pendingPayOnly
                                        ? 'Mostrar todos os lançamentos'
                                        : 'Filtrar só pagamentos a confirmar no saldo'
                                }
                                aria-pressed={pendingPayOnly}
                                aria-label={`${pendingCashOutCount} pagamento(s) a confirmar`}
                                onClick={() => setPendingPayOnly((v) => !v)}
                            >
                                {pendingCashOutCount}
                            </button>
                        ) : null}
                    </div>
                </div>
                {civilYearScope ? null : (
                    <div
                        className="dashboard-month-ledger__scope"
                        role="group"
                        aria-label="Recorte do extrato"
                    >
                        <button
                            type="button"
                            className={`dashboard-month-ledger__scope-btn${scope === 'day' ? ' is-active' : ''}`}
                            aria-pressed={scope === 'day'}
                            onClick={() => onScopeChange('day')}
                        >
                            Dia
                        </button>
                        <button
                            type="button"
                            className={`dashboard-month-ledger__scope-btn${scope === 'month' ? ' is-active' : ''}`}
                            aria-pressed={scope === 'month'}
                            onClick={() => onScopeChange('month')}
                        >
                            Mês
                        </button>
                    </div>
                )}
            </header>
            {items.length > 0 ? (
                <LedgerBucketFilter
                    counts={bucketCounts}
                    hidden={hidden}
                    onToggle={toggle}
                    onShowAll={showAll}
                />
            ) : null}
            {showDaySaldoInHeader ? (
                <LedgerExtratoDayBalanceLine
                    data={data}
                    year={year}
                    monthIndex={monthIndex}
                    day={selectedDay}
                    currency={currency}
                    variant="hint"
                    gainsInPeriod={gains}
                />
            ) : null}
            <div className={scrollClass}>
                {visible.length === 0 ? (
                    <p className="dashboard-month-ledger__empty">
                        {pendingPayOnly
                            ? 'Nenhum pagamento pendente neste recorte.'
                            : items.length === 0
                              ? 'Nenhum lançamento neste recorte.'
                              : 'Nenhum tipo selecionado — toque em Todos ou nos ícones.'}
                    </p>
                ) : (
                    <ul className="cash-heatmap-day-panel__list dashboard-month-ledger__list">
                        {visible.map((it, index) => {
                            const mi = it.monthIndex ?? monthIndex;
                            const prev = visible[index - 1];
                            const prevMi = prev ? (prev.monthIndex ?? monthIndex) : null;
                            const dayStarts =
                                (scope === 'month' || civilYearScope) &&
                                it.day > 0 &&
                                !it.ledgerCarryMonth &&
                                (index === 0 || prev.day !== it.day || prevMi !== mi);
                            return (
                                <Fragment key={it.id}>
                                    {dayStarts ? (
                                        <LedgerExtratoDayBalanceLine
                                            data={data}
                                            year={year}
                                            monthIndex={mi}
                                            day={it.day}
                                            currency={currency}
                                            withRule={index > 0}
                                            gainsInPeriod={gains}
                                        />
                                    ) : null}
                                    <LedgerExtratoRow
                                        item={it}
                                        currency={currency}
                                        day={it.day}
                                        variant="ledger"
                                        paySlot={it.cashOutPaySlot ?? 'none'}
                                        confirmBusyKey={confirmBusy}
                                        onOpenMovement={
                                            ledgerItemIsEditable(it)
                                                ? () => onOpenLedgerItem(it)
                                                : undefined
                                        }
                                        onConfirmCashOut={
                                            it.cashOutPaySlot === 'todo' && it.cashOutConfirm
                                                ? () =>
                                                      void onConfirmCashOut(
                                                          it.cashOutConfirm!.expenseId,
                                                          it.cashOutConfirm!.periodKey,
                                                          it.cashOutConfirm!.batch
                                                      )
                                                : undefined
                                        }
                                    />
                                </Fragment>
                            );
                        })}
                    </ul>
                )}
            </div>
            <GainFormModal
                open={gainModalOpen}
                editing={editingGain}
                accounts={accounts}
                allGains={gains}
                period={ledgerPeriod}
                civilYear={ledgerCivilYear}
                onClose={() => {
                    setGainModalOpen(false);
                    setEditingGain(null);
                }}
                onSaved={() => {
                    void refresh();
                }}
            />
            <ExpenseDetailModal
                open={detailExpense != null}
                expense={detailExpense}
                currency={currency}
                accountById={accountById}
                expenseAccounts={accounts}
                allExpenses={expenses}
                acceptedSplits={acceptedOutgoingSplits(splitBundle)}
                userProfile={userProfile}
                listPeriod={listPeriod}
                expenseDisplayDate={expenseRowDisplayDate}
                accountLabel={(id) => accountName(accounts, id)}
                statusLabel={expenseStatusLabel}
                sortKey="due"
                sortDir="asc"
                onSort={() => {}}
                onEdit={(m) => {
                    if (isCofrinhoApplicationExtratoRow(m)) return;
                    setEditingExpense(resolveExpenseBaseRow(m));
                    setExpenseModalOpen(true);
                }}
                onClose={() => setDetailExpense(null)}
            />
            <ExpenseFormModal
                open={expenseModalOpen}
                editing={editingExpense}
                accounts={accounts}
                allExpenses={expenses}
                ownerUserId={userProfile?.id}
                onClose={() => {
                    setExpenseModalOpen(false);
                    setEditingExpense(null);
                }}
                onSaved={() => {
                    void refresh();
                }}
            />
        </section>
    );
}