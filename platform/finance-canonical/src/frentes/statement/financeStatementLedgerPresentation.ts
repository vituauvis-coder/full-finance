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
import { computeWalletSaldoThroughCivilDay } from '../dashboard/domain/walletSaldoByAccount';
import { ledgerInvoiceCardIdFromItemId } from '../dashboard/domain/ledgerInvoiceCashOut';
import { canonicalMoneyAmount, roundMoneyHalfUp } from '../presentation/canonicalMoney';
import { calendarWalletGains } from '../calendar/calendarWalletGains';
import type { BuildDayDetailOptions } from '../dashboard/domain/cashHeatmap';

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
    now?: Date;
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
    civilYear: number,
    defaultMonthIndex: number
) {
    const mi = item.monthIndex ?? defaultMonthIndex;
    const civilDate =
        item.day === 0
            ? `${civilYear}-${String(mi + 1).padStart(2, '0')}-carry`
            : civilDateKey(civilYear, mi, item.day);
    return {
        id: item.id,
        day: item.day,
        monthIndex: mi,
        civilDate,
        kind: item.kind,
        title: item.title,
        amount: money(Number(item.amount) || 0),
        bank: item.bank ?? '',
        tag: item.tag ?? '',
        status: item.status ?? '',
        bucket: item.bucket ?? 'other',
        pending: Boolean(item.pending),
        liquidated: !item.pending && item.status !== 'Confirmar pagamento',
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

    const { civilYear, monthIndex, scope, filterDay } = params;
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

    const withBuckets = enrichLedgerItems(raw, expenses, gains, accounts);
    const enriched: EnrichedLedgerItem[] =
        scope === 'year' && params.fullCivilYear
            ? enrichLedgerExtratoItemsForYear({
                  items: withBuckets,
                  expenses,
                  gains,
                  accounts,
                  userProfile: data.userProfile,
                  splitBundle,
                  year: civilYear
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
                  filterDay: scope === 'day' ? filterDay ?? null : filterDay ?? null
              });

    const carryAmount = walletMonthFlowCarryBeforeCivilMonth(data, civilYear, monthIndex, undefined, now);
    const carryItem = buildMonthCarryLedgerItem(carryAmount, civilYear, monthIndex);

    const lines = enriched.map((it) => serializeLine(it, civilYear, monthIndex));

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

    for (const mi of monthsForBalances) {
        const days = ledgerMonthDayNumbers(civilYear, mi, now);
        const daysInScope =
            scope === 'day' && mi === monthIndex && filterDay != null ? [filterDay] : days;
        for (const day of daysInScope) {
            const balanceEnd = computeWalletSaldoThroughCivilDay(data, civilYear, mi, day, {
                gainsInPeriod: walletGains,
                now
            });
            dayBalances.push({
                civilDate: civilDateKey(civilYear, mi, day),
                day,
                monthIndex: mi,
                balanceEnd: money(balanceEnd)
            });
        }
    }

    const dayGroupsMap = new Map<string, typeof lines>();
    for (const line of lines) {
        const key = line.civilDate ?? '';
        const g = dayGroupsMap.get(key) ?? [];
        g.push(line);
        dayGroupsMap.set(key, g);
    }
    const dayGroups = [...dayGroupsMap.entries()]
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([civilDate, groupLines]) => {
            const sample = groupLines[0]!;
            const bal = dayBalances.find(
                (d) => d.civilDate === civilDate || (sample.day === d.day && sample.monthIndex === d.monthIndex)
            );
            return {
                civilDate,
                day: sample.day,
                monthIndex: sample.monthIndex ?? monthIndex,
                balanceEnd: bal?.balanceEnd ?? null,
                lineCount: groupLines.length,
                lines: groupLines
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
                dayBalance: 'computeWalletSaldoThroughCivilDay',
                carry: 'walletMonthFlowCarryBeforeCivilMonth'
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