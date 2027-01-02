/**
 * Fase 5.5 — Extrato (ledger) — builder isolado; exposto via calendar/read-only quando includeLedger=1.
 */
import type { FinanceData } from '../../lib/types/finance';
import { acceptedOutgoingSplits } from '../dashboard/domain/splitRequestsForBalance';
import {
    buildMonthCarryLedgerItem,
    buildMonthLedgerItems,
    buildYearLedgerItems,
    ledgerMonthDayNumbers,
    type LedgerItem
} from '../dashboard/domain/monthLedger';
import {
    enrichLedgerExtratoItems,
    enrichLedgerExtratoItemsForYear,
    type EnrichedLedgerItem
} from '../dashboard/domain/ledgerExtratoEnrichment';
import { enrichLedgerItems } from '../dashboard/domain/ledgerItemVisual';
import { walletMonthFlowCarryBeforeCivilMonth } from '../dashboard/domain/walletMonthFlowSaldo';
import { ledgerInvoiceCardIdFromItemId } from '../dashboard/domain/ledgerInvoiceCashOut';
import { canonicalMoneyAmount, roundMoneyHalfUp } from '../presentation/canonicalMoney';
import type { BuildDayDetailOptions } from '../dashboard/domain/cashHeatmap';
import { getCashBalanceMonthSnapshotCached } from '../dashboard/domain/cashBalanceMonthHistory';
import {
    createFinanceCalendarReadScratch,
    markPerf,
    type FinanceCalendarReadScratch
} from '../calendar/financeCalendarReadScratch';
import { listPendingCashOutForProfile } from '../dashboard/domain/ledgerExtratoEnrichment';
import { isSettledCashMovement } from '../dashboard/domain/confirmedCashSaldo';
import { calendarWalletGains } from '../calendar/calendarWalletGains';

export const FINANCE_STATEMENT_LEDGER_PRESENTATION_VERSION = 1 as const;

export type StatementLedgerScope = 'day' | 'month' | 'year';

export type BuildFinanceStatementLedgerParams = {
    data: FinanceData;
    civilYear: number;
    monthIndex: number;
    scope: StatementLedgerScope;
    filterDay?: number | null;
    /** Ano civil inteiro no escopo `year` (senão só `monthIndex`). */
    fullCivilYear?: boolean;
    /** Corte civil do mês (paridade calendar/read-only). */
    throughDay?: number;
    now?: Date;
    scratch?: FinanceCalendarReadScratch;
};

function money(n: number): string {
    return canonicalMoneyAmount(roundMoneyHalfUp(n));
}

function civilDateKey(year: number, monthIndex: number, day: number): string {
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return `${year}-${mm}-${dd}`;
}

function bareLedgerId(itemId: string): string {
    const parts = String(itemId).split(':');
    return parts.length > 1 ? parts.slice(1).join(':') : itemId;
}

function movementRef(item: EnrichedLedgerItem): {
    kind: 'expense' | 'gain' | 'invoice' | 'carry' | 'synthetic';
    id: string;
    endpoints: string[];
} | null {
    if (item.ledgerCarryMonth) {
        return { kind: 'carry', id: item.id, endpoints: [] };
    }
    if (item.kind === 'invoice') {
        const cardId = ledgerInvoiceCardIdFromItemId(item.id);
        if (!cardId) return null;
        return {
            kind: 'invoice',
            id: `invoice::${cardId}`,
            endpoints: ['GET /api/finance/invoices/read-only']
        };
    }
    const bare = bareLedgerId(item.id);
    if (bare.startsWith('gain-')) {
        return {
            kind: 'gain',
            id: bare.slice(5),
            endpoints: ['GET /api/finance/presentation/read-only']
        };
    }
    if (bare.startsWith('exp-')) {
        const endpoints = ['GET /api/finance/presentation/read-only'];
        if (item.paidFromCofrinho) {
            endpoints.push('GET /api/finance/cofrinhos/read-only');
        }
        return {
            kind: 'expense',
            id: bare.slice(4),
            endpoints
        };
    }
    return { kind: 'synthetic', id: item.id, endpoints: [] };
}

function serializeLine(
    item: EnrichedLedgerItem & { bucket?: string },
    data: FinanceData,
    civilYear: number,
    defaultMonthIndex: number,
    now: Date
) {
    const mi = item.monthIndex ?? defaultMonthIndex;
    const civilDate =
        item.day === 0
            ? `${civilYear}-${String(mi + 1).padStart(2, '0')}-carry`
            : civilDateKey(civilYear, mi, item.day);
    const amountNum = Number(item.amount);
    const amountOk = Number.isFinite(amountNum);
    return {
        id: item.id,
        day: item.day,
        monthIndex: mi,
        civilDate,
        kind: item.kind,
        title: item.title,
        amount: amountOk ? money(amountNum) : null,
        amountDataAvailable: amountOk,
        bank: item.bank ?? '',
        tag: item.tag ?? '',
        status: item.status ?? '',
        bucket: item.bucket ?? 'other',
        pending: Boolean(item.pending),
        /** Impacto efetivo no caixa (`isSettledCashMovement`) — distinto de `pending`/`status`. */
        liquidated:
            item.day > 0 &&
            isSettledCashMovement(
                item,
                data,
                civilYear,
                mi,
                item.day,
                now
            ),
        estornoExpectativa: Boolean(item.estornoExpectativa),
        rateioPendente: Boolean(item.rateioPendente),
        rateioDirection: item.rateioDirection ?? '',
        paidFromCofrinho: Boolean(item.paidFromCofrinho),
        cardInvoicePayment: Boolean(item.cardInvoicePayment),
        cashOutPaySlot: item.cashOutPaySlot ?? 'none',
        cashOutConfirm: item.cashOutConfirm
            ? {
                  expenseId: item.cashOutConfirm.expenseId,
                  periodKey: item.cashOutConfirm.periodKey,
                  batch: item.cashOutConfirm.batch
              }
            : null,
        movementRef: movementRef(item)
    };
}

/** Paridade `DashboardMonthLedger` (extrato: true). */
export function buildFinanceStatementLedgerPresentation(
    params: BuildFinanceStatementLedgerParams
) {
    const now = params.now ?? new Date();
    const data = params.data;
    const expenses = data.userExpenses ?? [];
    const gains = data.userGains ?? [];
    const accounts = data.userAccounts ?? [];
    const splitBundle = data.expenseSplitRequests;
    const splitRequests = acceptedOutgoingSplits(splitBundle);
    const dayDetailOptions: BuildDayDetailOptions = {
        extrato: true,
        splitRequests,
        userProfile: data.userProfile ?? null
    };

    const { civilYear, monthIndex, scope, filterDay, throughDay } = params;
    const scratch = params.scratch ?? createFinanceCalendarReadScratch();
    const tLedger0 = performance.now();
    let raw: LedgerItem[];
    if (scope === 'year') {
        const filterMi = params.fullCivilYear ? undefined : monthIndex;
        raw = buildYearLedgerItems(
            expenses,
            gains,
            accounts,
            civilYear,
            filterMi ?? null,
            dayDetailOptions
        );
    } else {
        const day = scope === 'day' ? (filterDay ?? null) : filterDay ?? null;
        raw = buildMonthLedgerItems(
            expenses,
            gains,
            accounts,
            civilYear,
            monthIndex,
            scope === 'day' ? day : filterDay ?? null,
            dayDetailOptions
        );
    }

    let pendingCashOuts = scratch.pendingCashOuts;
    if (!pendingCashOuts) {
        try {
            pendingCashOuts = listPendingCashOutForProfile(accounts, expenses, data.userProfile);
        } catch {
            pendingCashOuts = [];
        }
        scratch.pendingCashOuts = pendingCashOuts;
    }

    const tItemsEnd = performance.now();
    markPerf(scratch, 'ledgerBuildItemsMs', tItemsEnd - tLedger0);

    const withBuckets = enrichLedgerItems(raw, expenses, gains, accounts);
    const carryAmount = roundMoneyHalfUp(
        walletMonthFlowCarryBeforeCivilMonth(data, civilYear, monthIndex, undefined, now)
    );
    const carryItem = buildMonthCarryLedgerItem(carryAmount, civilYear, monthIndex);

    const tEnrich0 = performance.now();
    const enriched: EnrichedLedgerItem[] =
        scope === 'year' && params.fullCivilYear
            ? enrichLedgerExtratoItemsForYear({
                  items: withBuckets,
                  expenses,
                  gains,
                  accounts,
                  userProfile: data.userProfile,
                  splitBundle,
                  year: civilYear,
                  pendingCashOuts,
                  now,
                  financeData: data
              })
            : enrichLedgerExtratoItems({
                  items: withBuckets,
                  expenses,
                  gains,
                  accounts,
                  userProfile: data.userProfile,
                  splitBundle,
                  year: civilYear,
                  monthIndex,
                  filterDay: scope === 'day' ? filterDay ?? null : filterDay ?? null,
                  pendingCashOuts,
                  now,
                  financeData: data,
                  carryAmount
              });
    markPerf(scratch, 'ledgerEnrichMs', performance.now() - tEnrich0);

    const tSer0 = performance.now();
    const lines = enriched.map((it) => serializeLine(it, data, civilYear, monthIndex, now));
    markPerf(scratch, 'ledgerSerializeMs', performance.now() - tSer0);

    const walletGains = calendarWalletGains(data, {
        view: scope === 'year' && params.fullCivilYear ? 'year' : 'month',
        monthIndex,
        civilYear,
        now
    });

    const monthsForBalances =
        scope === 'year' && params.fullCivilYear
            ? Array.from({ length: 12 }, (_, i) => i)
            : [monthIndex];

    const dayBalances: Array<{
        civilDate: string;
        day: number;
        monthIndex: number;
        balanceEnd: string;
    }> = [];

    const tBal0 = performance.now();
    const lineDaysByMonth = new Map<number, Set<number>>();
    for (const line of lines) {
        if (line.day <= 0) continue;
        const mi = line.monthIndex ?? monthIndex;
        const set = lineDaysByMonth.get(mi) ?? new Set<number>();
        set.add(line.day);
        lineDaysByMonth.set(mi, set);
    }

    const yearScopeSparseBalances = scope === 'year' && params.fullCivilYear;

    for (const mi of monthsForBalances) {
        const days = ledgerMonthDayNumbers(civilYear, mi, now);
        let daysInScope =
            scope === 'day' && mi === monthIndex && filterDay != null ? [filterDay] : days;
        if (yearScopeSparseBalances) {
            const withLines = lineDaysByMonth.get(mi);
            daysInScope = withLines ? daysInScope.filter((d) => withLines.has(d)) : [];
        }
        for (const day of daysInScope) {
            if (throughDay != null && mi === monthIndex && day > throughDay) continue;
            const snap = getCashBalanceMonthSnapshotCached(
                data,
                civilYear,
                mi,
                day,
                scratch.cashBalanceMonths,
                { now, walletGains }
            );
            const balanceEnd = snap.balanceEnd;
            dayBalances.push({
                civilDate: civilDateKey(civilYear, mi, day),
                day,
                monthIndex: mi,
                balanceEnd: money(balanceEnd),
                balanceSemantics: 'cashSaldo' as const,
                totalInSettled: money(snap.totalIn),
                totalOutSettled: money(snap.totalOut)
            });
        }
    }
    markPerf(scratch, 'ledgerDayBalancesMs', performance.now() - tBal0);
    markPerf(scratch, 'ledgerTotalMs', performance.now() - tLedger0);

    const dayGroupsMap = new Map<string, string[]>();
    for (const line of lines) {
        const key = line.civilDate ?? '';
        const g = dayGroupsMap.get(key) ?? [];
        g.push(line.id);
        dayGroupsMap.set(key, g);
    }
    const balanceByDate = new Map(dayBalances.map((d) => [d.civilDate, d]));
    const dayGroups = [...dayGroupsMap.entries()]
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([civilDate, lineIds]) => {
            const bal = balanceByDate.get(civilDate);
            const sampleLine = lines.find((l) => l.civilDate === civilDate);
            return {
                civilDate,
                day: sampleLine?.day ?? bal?.day ?? 0,
                monthIndex: sampleLine?.monthIndex ?? bal?.monthIndex ?? monthIndex,
                balanceEnd: bal?.balanceEnd ?? null,
                balanceSemantics: bal ? ('cashSaldo' as const) : null,
                lineCount: lineIds.length,
                lineIds
            };
        });

    return {
        meta: {
            version: FINANCE_STATEMENT_LEDGER_PRESENTATION_VERSION,
            scope,
            semantics: 'extrato' as const,
            lineCount: lines.length,
            sources: {
                items: 'buildMonthLedgerItems | buildYearLedgerItems',
                enrich: 'enrichLedgerExtratoItems(ForYear)',
                dayBalance:
                    'cashSaldo: buildCashBalanceMonthDaySections (mês) ou saldo por dia com movimento (ano civil)',
                carry: 'walletMonthFlowCarryBeforeCivilMonth',
                dayGroups: 'agrupamento por civilDate; lineIds referenciam ledger.lines (sem duplicar payload)'
            },
            lineFields: {
                pending: 'pagamento/recebimento do lançamento (extrato web)',
                status: 'rótulo legível (Pago, Pendente, Recebido, Confirmar pagamento, …)',
                liquidated:
                    'impacto efetivo no caixa — isSettledCashMovement; ver PHASE5_5_LEDGER_LIQUIDATED_SEMANTICS.md',
                paidFromCofrinho: 'gasto sem débito na conta corrente (Cofrinho viagem)'
            }
        },
        carry: carryItem
            ? {
                  amount: money(carryAmount),
                  kind: carryAmount >= 0 ? ('gain' as const) : ('expense' as const),
                  title: carryItem.title
              }
            : null,
        lines,
        dayGroups,
        dayBalances
    };
}