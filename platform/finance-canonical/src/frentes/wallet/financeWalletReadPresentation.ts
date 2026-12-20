/**
 * Fase 5.3 — Carteira e investimentos read-only (paridade Carteira web / C.6 Apple).
 */
import type { Account, FinanceData } from '../../lib/types/finance';
import { gainsWithSyntheticExpectedSplits } from '../dashboard/domain/syntheticSplitGains';
import {
    computeWalletSaldoByAccount,
    computeWalletSaldoThroughCivilDay
} from '../dashboard/domain/walletSaldoByAccount';
import {
    buildWalletCatalogCashSlices,
    sumWalletCatalogCashSlices
} from '../presentation/walletCatalogCashSlices';
import { canonicalMoneyAmount, toCanonicalMoney } from '../presentation/canonicalMoney';
import { buildWalletCatalogGroups, type WalletCatalogFacet, type WalletCatalogGroup } from '../dinheiro/domain/walletCatalogGroups';
import { creditCardDueAmount, computeWalletSummaryStats } from '../dinheiro/domain/walletSummaryStats';
import { walletDisplayCashBalance } from '../dinheiro/domain/walletCashBalance';
import {
    parseWalletReadCivilYear,
    parseWalletReadPeriod,
    parseWalletReadThroughDay,
    type BuildFinanceWalletReadParams
} from './financeWalletReadParams';

export const FINANCE_WALLET_READ_PRESENTATION_VERSION = 1 as const;

export type WalletReadFacet =
    | { kind: 'balance' | 'investment' | 'savings'; accountId: string; label: string; amount: string }
    | {
          kind: 'credit';
          cardId: string;
          invoice: string;
          limit: string;
          dueDay?: number | null;
          closeDay?: number | null;
      }
    | { kind: 'debit' | 'food' | 'meal' | 'store'; cardId: string; spend: string }
    | {
          kind: 'cofrinho';
          accountId: string;
          balance: string;
          monthApplied: string;
          accumulated: string;
          withdrawn: string;
          net: string;
          monthAccumulated: string;
          monthWithdrawn: string;
          lastEventAt: string | null;
          ledgerAccountId?: string;
      };

export type WalletReadGroup = {
    id: string;
    title: string;
    themeClass: string;
    primaryAccountId: string;
    rowKind: string;
    displayCash: string;
    facetKinds: string[];
    facets: WalletReadFacet[];
    linkedCreditCardIds: string[];
    linkedDebitCardIds: string[];
};

export type FinanceWalletReadPresentation = {
    meta: {
        version: typeof FINANCE_WALLET_READ_PRESENTATION_VERSION;
        period: string;
        civilYear: number;
        civilMonth: number;
        monthIndex: number;
        throughDay: number;
        currency: string;
        timeZone: string;
    };
    summaryStats: {
        monthInvoices: string;
        limitTotal: string;
        purchasingPower: string;
        limitUsagePct: number;
        creditCardCount: number;
    };
    accountBalance: {
        throughDay: number;
        total: { amount: string };
        byAccount: Array<{ accountId: string; label: string; amount: string }>;
    };
    availableCash: {
        total: { amount: string };
        byAccount: Array<{ accountId: string; label: string; amount: string }>;
    };
    groups: WalletReadGroup[];
};

function moneyString(n: number): string {
    return canonicalMoneyAmount(n);
}

const FACET_KIND_ORDER = [
    'balance',
    'savings',
    'investment',
    'credit',
    'store',
    'debit',
    'food',
    'meal',
    'cofrinho'
] as const;

/** Índice alinhado às facetas serializadas — não replica `walletFunctions` sem dado. */
function facetKindsFromFacets(facets: WalletReadFacet[]): string[] {
    const present = new Set(facets.map((f) => f.kind));
    return FACET_KIND_ORDER.filter((k) => present.has(k));
}

function sumRounded(values: string[]): string {
    const total = values.reduce((acc, raw) => acc + (parseFloat(raw) || 0), 0);
    return canonicalMoneyAmount(total);
}

export function serializeWalletReadFacet(f: WalletCatalogFacet): WalletReadFacet {
    switch (f.kind) {
        case 'balance':
        case 'investment':
        case 'savings':
            return {
                kind: f.kind,
                accountId: String(f.account.id),
                label: f.label,
                amount: moneyString(f.amount)
            };
        case 'credit':
            return {
                kind: 'credit',
                cardId: String(f.card.id),
                invoice: moneyString(f.invoice),
                limit: moneyString(f.limit),
                dueDay: f.dueDay ?? null,
                closeDay: f.closeDay ?? null
            };
        case 'debit':
        case 'food':
        case 'meal':
        case 'store':
            return { kind: f.kind, cardId: String(f.card.id), spend: moneyString(f.spend) };
        case 'cofrinho':
            return {
                kind: 'cofrinho',
                accountId: String(f.account.id),
                balance: moneyString(f.balance),
                monthApplied: moneyString(f.monthApplied),
                accumulated: moneyString(f.accumulated),
                withdrawn: moneyString(f.withdrawn),
                net: moneyString(f.net),
                monthAccumulated: moneyString(f.monthAccumulated),
                monthWithdrawn: moneyString(f.monthWithdrawn),
                lastEventAt: f.lastEventAt,
                ledgerAccountId: f.ledgerAccountId
            };
        default: {
            const unexpected: never = f;
            const kind = (unexpected as { kind?: string } | null)?.kind ?? 'undefined';
            throw new Error(`Facet de carteira desconhecido: ${kind}`);
        }
    }
}

function serializeGroup(
    group: WalletCatalogGroup,
    data: FinanceData,
    year: number,
    monthIndex: number,
    asOf: Date
): WalletReadGroup {
    const display = walletDisplayCashBalance(data, group.primaryAccount, {
        year,
        monthIndex,
        asOf
    });
    const row = group.row;
    let linkedCreditCardIds: string[] = [];
    let linkedDebitCardIds: string[] = [];
    if (row.kind === 'bank') {
        linkedCreditCardIds = row.creditCards.map((c) => String(c.id));
        linkedDebitCardIds = row.debitCards.map((c) => String(c.id));
    }
    const facets = group.facets.map(serializeWalletReadFacet);
    return {
        id: group.id,
        title: group.title,
        themeClass: group.themeClass,
        primaryAccountId: String(group.primaryAccount.id),
        rowKind: row.kind,
        displayCash: moneyString(display),
        facetKinds: facetKindsFromFacets(facets),
        facets,
        linkedCreditCardIds,
        linkedDebitCardIds
    };
}

export function buildFinanceWalletReadPresentation(
    data: FinanceData,
    params: BuildFinanceWalletReadParams
): FinanceWalletReadPresentation {
    const now = params.now ?? new Date();
    const civil = parseWalletReadPeriod(params.period);
    const civilYear = parseWalletReadCivilYear(params.civilYear, now.getFullYear());
    const monthIndex = civil.monthIndex;
    const throughDay = parseWalletReadThroughDay(params.throughDay, civilYear, monthIndex, now);
    const currency = data.userProfile?.currency ?? 'BRL';
    const internalPeriod = civil.internalPeriod;

    const creditAmount = (card: Account) => creditCardDueAmount(card, data, civilYear, monthIndex);
    const groups = buildWalletCatalogGroups(data, civilYear, monthIndex, creditAmount);
    const stats = computeWalletSummaryStats(data, civilYear, monthIndex);

    const gainsIncome = gainsWithSyntheticExpectedSplits({
        period: internalPeriod,
        civilYear,
        gains: data.userGains ?? [],
        expenses: data.userExpenses ?? [],
        accounts: data.userAccounts ?? [],
        splitBundle: data.expenseSplitRequests,
        now
    });
    const saldoSlices = computeWalletSaldoByAccount(data, civilYear, monthIndex, throughDay, {
        gainsInPeriod: gainsIncome,
        now
    });
    const saldoTotal = computeWalletSaldoThroughCivilDay(data, civilYear, monthIndex, throughDay, {
        gainsInPeriod: gainsIncome,
        now
    });
    const cashSlices = buildWalletCatalogCashSlices(data, civilYear, monthIndex, now).sort(
        (a, b) => b.amount - a.amount || a.label.localeCompare(b.label, 'pt-BR')
    );
    const cashTotal = sumWalletCatalogCashSlices(cashSlices);
    const serializedGroups = groups.map((g) => serializeGroup(g, data, civilYear, monthIndex, now));
    const creditFacets = serializedGroups.flatMap((g) => g.facets.filter((f) => f.kind === 'credit'));
    const monthInvoices = sumRounded(creditFacets.map((f) => (f.kind === 'credit' ? f.invoice : '0.00')));
    const limitTotal = sumRounded(creditFacets.map((f) => (f.kind === 'credit' ? f.limit : '0.00')));
    const invoiceNum = parseFloat(monthInvoices) || 0;
    const limitNum = parseFloat(limitTotal) || 0;
    const purchasingPower = canonicalMoneyAmount(Math.max(0, limitNum - invoiceNum));
    const limitUsagePct = limitNum > 0 ? Math.min(100, (invoiceNum / limitNum) * 100) : 0;

    return {
        meta: {
            version: FINANCE_WALLET_READ_PRESENTATION_VERSION,
            period: civil.externalPeriod,
            civilYear,
            civilMonth: civil.civilMonth,
            monthIndex,
            throughDay,
            currency,
            timeZone: 'America/Recife'
        },
        summaryStats: {
            monthInvoices,
            limitTotal,
            purchasingPower,
            limitUsagePct,
            creditCardCount: stats.creditCardCount
        },
        accountBalance: {
            throughDay,
            total: toCanonicalMoney(saldoTotal),
            byAccount: saldoSlices.map((s) => ({
                accountId: s.accountId,
                label: s.label,
                amount: canonicalMoneyAmount(s.amount)
            }))
        },
        availableCash: {
            total: toCanonicalMoney(cashTotal),
            byAccount: cashSlices.map((s) => ({
                accountId: s.accountId,
                label: s.label,
                amount: canonicalMoneyAmount(s.amount)
            }))
        },
        groups: serializedGroups
    };
}