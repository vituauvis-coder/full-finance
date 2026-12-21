/**
 * Fase 5.2 — Calendário financeiro read-only (paridade Carteira / cashHeatmap).
 */
import type { FinanceData } from '../../lib/types/finance';
import { isCivilYearPeriod } from '../../lib/period';
import { daysInCivilMonth } from '../presentation/canonicalPeriod';
import {
    buildDayDetailItemsTyped,
    buildMonthDayMapTyped,
    buildYearMonthMapTyped,
    formatHeatmapMonthLabel,
    resolveHeatmapMonth,
    type BuildDayDetailOptions,
    type DayAgg,
    type DayDetailItem
} from '../dashboard/domain/cashHeatmap';
import { getCashBalanceDaySnapshot } from '../dashboard/domain/cashBalanceMonthHistory';
import { acceptedOutgoingSplits } from '../dashboard/domain/splitRequestsForBalance';
import {
    parseCalendarCivilYear,
    parseCalendarDetailDay,
    parseCalendarPeriod,
    parseCalendarSemantics,
    parseCalendarThroughDay,
    parseCalendarView,
    type CalendarLedgerScope,
    type CalendarReadSemantics,
    type CalendarReadView
} from './financeCalendarReadParams';
import { calendarWalletGains } from './calendarWalletGains';
import { buildFinanceStatementLedgerPresentation } from '../statement/financeStatementLedgerPresentation';
import {
    calendarReadPerfEnabled,
    createFinanceCalendarReadScratch,
    markPerf,
    type FinanceCalendarReadScratch
} from './financeCalendarReadScratch';

export const FINANCE_CALENDAR_READ_PRESENTATION_VERSION = 1 as const;

export type BuildFinanceCalendarReadParams = {
    period: string;
    civilYear: number;
    throughDay?: number;
    view?: CalendarReadView;
    detailDay?: number;
    semantics?: CalendarReadSemantics;
    /** Fase 5.5 — extrato completo (opcional; não roda sem `true`). */
    includeLedger?: boolean;
    ledgerScope?: CalendarLedgerScope;
    ledgerDay?: number;
    /** Testes — default `new Date()`. */
    now?: Date;
    /** Reutilização intra-request (calendário + ledger). */
    scratch?: FinanceCalendarReadScratch;
};

function moneyString(n: number): string {
    return (Math.round(n * 100) / 100).toFixed(2);
}

function civilDateKey(year: number, monthIndex: number, day: number): string {
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return `${year}-${mm}-${dd}`;
}

function serializeFatura(f: { cardId: string; cardName: string; amount: number; dueKey?: string }) {
    return {
        cardId: f.cardId ?? '',
        cardName: f.cardName ?? '',
        amount: moneyString(f.amount),
        dueKey: f.dueKey ?? ''
    };
}

function serializeDayAgg(
    agg: DayAgg,
    extras?: {
        netFlow?: number;
        cumulativeNetFlow?: number;
        balanceEnd?: number;
        totalInSettled?: number;
        totalOutSettled?: number;
    }
) {
    return {
        totalEntrada: moneyString(agg.totalEntrada),
        totalSaida: moneyString(agg.totalSaida),
        nivelSaida: agg.nivelSaida,
        temFatura: agg.temFatura,
        faturas: (agg.faturas ?? []).map(serializeFatura),
        ...(extras?.netFlow != null ? { netFlow: moneyString(extras.netFlow) } : {}),
        ...(extras?.cumulativeNetFlow != null
            ? { cumulativeNetFlow: moneyString(extras.cumulativeNetFlow) }
            : {}),
        ...(extras?.balanceEnd != null ? { balanceEnd: moneyString(extras.balanceEnd) } : {}),
        ...(extras?.totalInSettled != null ? { totalInSettled: moneyString(extras.totalInSettled) } : {}),
        ...(extras?.totalOutSettled != null ? { totalOutSettled: moneyString(extras.totalOutSettled) } : {})
    };
}

function serializeDayDetailItem(item: DayDetailItem) {
    return {
        id: item.id,
        kind: item.kind,
        title: item.title,
        amount: moneyString(item.amount),
        bank: item.bank ?? '',
        tag: item.tag ?? '',
        status: item.status ?? '',
        pending: Boolean(item.pending),
        estornoExpectativa: Boolean(item.estornoExpectativa),
        rateioPendente: Boolean(item.rateioPendente),
        rateioDirection: item.rateioDirection ?? '',
        ledgerCarryMonth: Boolean(item.ledgerCarryMonth),
        paidFromCofrinho: Boolean(item.paidFromCofrinho),
        cardInvoicePayment: Boolean(item.cardInvoicePayment),
        linkedCashAccountId: item.linkedCashAccountId ?? ''
    };
}

function semanticsDoc(semantics: CalendarReadSemantics) {
    const base = {
        cashFlow:
            'buildMonthDayMapTyped — entradas: calendarWalletGains (= Carteira walletGains / filterGainsInPeriod + projeção); saídas na data civil; faturas no vencimento',
        cashSaldo:
            'Saldo em conta: balanceEnd e totais liquidados por dia via getCashBalanceDaySnapshot; mapa mensal segue heatmap cashFlow',
        extrato:
            'buildDayDetailItemsTyped extrato=true — cofrinho viagem, divisão líquida, sem linha reembolso rateio duplicada',
        dayDetail: 'buildDayDetailItemsTyped — flags conforme semantics'
    };
    return {
        active: semantics,
        monthMap: base.cashFlow,
        settledOverlay: semantics === 'cashSaldo' ? base.cashSaldo : undefined,
        dayDetail: semantics === 'extrato' ? base.extrato : semantics === 'cashSaldo' ? base.cashSaldo : base.dayDetail
    };
}

function dayDetailOptions(data: FinanceData, semantics: CalendarReadSemantics): BuildDayDetailOptions {
    const splitRequests = acceptedOutgoingSplits(data.expenseSplitRequests);
    const userProfile = data.userProfile ?? null;
    if (semantics === 'extrato') {
        return { extrato: true, splitRequests, userProfile };
    }
    if (semantics === 'cashSaldo') {
        return { cashSaldo: true, splitRequests, userProfile };
    }
    return { splitRequests, userProfile };
}

export type FinanceCalendarReadPresentation = ReturnType<typeof buildFinanceCalendarReadPresentation>;

export function buildFinanceCalendarReadPresentation(
    data: FinanceData,
    params: BuildFinanceCalendarReadParams
) {
    const now = params.now ?? new Date();
    const scratch = params.scratch ?? createFinanceCalendarReadScratch();
    const tAll0 = performance.now();
    const periodParsed = parseCalendarPeriod(params.period);
    const civilYear = parseCalendarCivilYear(params.civilYear, now.getFullYear());
    const view = parseCalendarView(params.view);
    const semantics = parseCalendarSemantics(params.semantics);

    let year = civilYear;
    let monthIndex: number;
    if (periodParsed.monthIndex != null) {
        monthIndex = periodParsed.monthIndex;
    } else {
        const resolved = resolveHeatmapMonth(periodParsed.externalPeriod, civilYear, now);
        year = resolved.year;
        monthIndex = resolved.monthIndex;
    }
    const throughDay = parseCalendarThroughDay(params.throughDay, year, monthIndex, now);
    const detailDay = parseCalendarDetailDay(params.detailDay, year, monthIndex);

    const expenses = data.userExpenses ?? [];
    const accounts = data.userAccounts ?? [];
    const currency = data.userProfile?.currency?.trim() || 'BRL';
    const walletGains = calendarWalletGains(data, {
        view,
        monthIndex,
        civilYear: view === 'year' ? civilYear : year,
        now
    });

    const detailOpts = dayDetailOptions(data, semantics);

    let monthBlock: {
        year: number;
        monthIndex: number;
        label: string;
        days: Array<{ day: number; [key: string]: unknown }>;
    } | null = null;

    let yearBlock: {
        year: number;
        months: Array<{ monthIndex: number; [key: string]: unknown }>;
    } | null = null;

    if (view === 'month') {
        const tHeat0 = performance.now();
        const dayMap = buildMonthDayMapTyped(expenses, walletGains, accounts, year, monthIndex);
        const daysInMonth = daysInCivilMonth(year, monthIndex);
        let cumulativeNet = 0;
        const days: Array<{ day: number; [key: string]: unknown }> = [];
        for (let day = 1; day <= daysInMonth; day++) {
            const agg =
                dayMap.get(day) ??
                ({
                    totalSaida: 0,
                    totalEntrada: 0,
                    temFatura: false,
                    nivelSaida: 0,
                    faturas: []
                } satisfies DayAgg);
            const netFlow = agg.totalEntrada - agg.totalSaida;
            if (day <= throughDay) {
                cumulativeNet += netFlow;
            }
            const extras: Parameters<typeof serializeDayAgg>[1] = {
                netFlow,
                cumulativeNetFlow: day <= throughDay ? cumulativeNet : undefined
            };
            if (semantics === 'cashSaldo') {
                const snap = getCashBalanceDaySnapshot(data, year, monthIndex, day, scratch.cashBalanceMonths, {
                    now
                });
                extras.balanceEnd = snap.balanceEnd;
                extras.totalInSettled = snap.totalIn;
                extras.totalOutSettled = snap.totalOut;
            }
            days.push({ day, ...serializeDayAgg(agg, extras) });
        }
        monthBlock = {
            year,
            monthIndex,
            label: formatHeatmapMonthLabel(year, monthIndex),
            days
        };
        markPerf(scratch, 'calendarHeatmapMs', performance.now() - tHeat0);
    }

    if (view === 'year') {
        const monthMap = buildYearMonthMapTyped(expenses, walletGains, accounts, civilYear);
        const months: Array<{ monthIndex: number; [key: string]: unknown }> = [];
        for (let mi = 0; mi < 12; mi++) {
            const agg =
                monthMap.get(mi) ??
                ({
                    totalSaida: 0,
                    totalEntrada: 0,
                    temFatura: false,
                    nivelSaida: 0,
                    faturas: []
                } satisfies DayAgg);
            months.push({
                monthIndex: mi,
                ...serializeDayAgg(agg, {
                    netFlow: agg.totalEntrada - agg.totalSaida
                })
            });
        }
        yearBlock = { year: civilYear, months };
    }

    let dayDetailBlock: {
        civilDate: string;
        items: ReturnType<typeof serializeDayDetailItem>[];
    } | null = null;

    if (detailDay != null) {
        const items = buildDayDetailItemsTyped(
            expenses,
            walletGains,
            accounts,
            year,
            monthIndex,
            detailDay,
            detailOpts
        );
        dayDetailBlock = {
            civilDate: civilDateKey(year, monthIndex, detailDay),
            items: items.map(serializeDayDetailItem)
        };
    }

    const civilMonth = monthIndex + 1;
    const externalPeriod =
        periodParsed.monthIndex == null && isCivilYearPeriod(periodParsed.externalPeriod)
            ? 'civil-year'
            : `month-${civilMonth}`;

    const includeLedger = params.includeLedger === true;
    const ledgerScope = params.ledgerScope ?? 'month';
    let ledgerBlock: ReturnType<typeof buildFinanceStatementLedgerPresentation> | null = null;
    if (includeLedger) {
        const fullCivilYear =
            ledgerScope === 'year' && isCivilYearPeriod(periodParsed.externalPeriod);
        const filterDay =
            ledgerScope === 'day'
                ? (params.ledgerDay ?? detailDay ?? (() => {
                      throw new Error('ledgerDay ou detailDay obrigatório para ledgerScope=day');
                  })())
                : null;
        ledgerBlock = buildFinanceStatementLedgerPresentation({
            data,
            civilYear,
            monthIndex,
            scope: ledgerScope,
            filterDay,
            fullCivilYear,
            throughDay,
            now,
            scratch
        });
    }

    const presentationVersion = includeLedger ? 2 : FINANCE_CALENDAR_READ_PRESENTATION_VERSION;
    markPerf(scratch, 'calendarPresentationMs', performance.now() - tAll0);
    const perfMeta =
        calendarReadPerfEnabled() && scratch.perf && Object.keys(scratch.perf).length > 0
            ? { perf: { ...scratch.perf } }
            : {};

    return {
        meta: {
            version: presentationVersion,
            period: externalPeriod,
            civilYear,
            civilMonth,
            monthIndex,
            throughDay,
            currency,
            timeZone: 'America/Recife',
            view,
            semantics,
            semanticsDoc: semanticsDoc(semantics),
            ...perfMeta,
            ...(includeLedger
                ? {
                      ledger: {
                          included: true,
                          scope: ledgerScope,
                          semantics: 'extrato' as const
                      }
                  }
                : {}),
            sources: {
                gains: 'calendarWalletGains → gainsWithSyntheticExpectedSplits',
                monthMap: 'buildMonthDayMapTyped',
                yearMap: 'buildYearMonthMapTyped',
                dayDetail: 'buildDayDetailItemsTyped',
                ...(includeLedger ? { ledger: 'buildFinanceStatementLedgerPresentation' } : {})
            }
        },
        month: monthBlock,
        year: yearBlock,
        dayDetail: dayDetailBlock,
        ...(ledgerBlock ? { ledger: ledgerBlock } : {})
    };
}