/**
 * TD-29 — próximos compromissos via extrato/calendário oficial (sem motor paralelo).
 */
import type { FinanceData } from '../../lib/types/finance';
import { buildMonthDayDetailItemsMap } from '@motor/dinheiro/cash-heatmap.js';
import { acceptedOutgoingSplits } from '../dashboard/domain/splitRequestsForBalance';
import { calendarWalletGains } from '../calendar/calendarWalletGains';
import { gainCountsAsIncome } from '../dinheiro/domain/gainIncome';
import {
    civilDateKeyFromInstant,
    civilPartsInRecife,
    formatMoneyBrl,
    formatPtBrDate,
    parseIsoDateKey,
    startOfCivilDayRecife
} from './notificationCivilTime';
import type { NotificationFeedItemDraft } from './financeNotificationsTypes';

function civilDateKey(year: number, monthIndex: number, day: number): string {
    return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function monthsInHorizon(now: Date, horizonDays: number): { year: number; monthIndex: number }[] {
    const start = civilPartsInRecife(now);
    const endMs = startOfCivilDayRecife(now).getTime() + horizonDays * 86_400_000;
    const end = civilPartsInRecife(new Date(endMs));
    const out: { year: number; monthIndex: number }[] = [];
    let y = start.year;
    let m = start.monthIndex;
    while (y < end.year || (y === end.year && m <= end.monthIndex)) {
        out.push({ year: y, monthIndex: m });
        m += 1;
        if (m > 11) {
            m = 0;
            y += 1;
        }
    }
    return out;
}

function dayNumbersForUpcomingMonth(
    year: number,
    monthIndex: number,
    now: Date
): number[] {
    const civil = civilPartsInRecife(now);
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    if (year < civil.year || (year === civil.year && monthIndex < civil.monthIndex)) {
        return [];
    }
    if (year > civil.year || monthIndex > civil.monthIndex) {
        return Array.from({ length: daysInMonth }, (_, i) => i + 1);
    }
    return Array.from({ length: daysInMonth - civil.day + 1 }, (_, i) => civil.day + i);
}

function bareGainId(ledgerItemId: string): string | null {
    const core = String(ledgerItemId).split(':').pop() ?? '';
    if (core.startsWith('gain-')) return core.slice(5);
    return null;
}

export function buildUpcomingCommitmentsFromOfficialLedger(
    data: FinanceData,
    now: Date,
    horizonDays: number,
    limit: number
): NotificationFeedItemDraft[] {
    const todayKey = civilDateKeyFromInstant(now);
    const horizonEndKey = civilDateKeyFromInstant(
        new Date(startOfCivilDayRecife(now).getTime() + horizonDays * 86_400_000)
    );
    const currency = String(data.userProfile?.currency ?? 'BRL');
    const splitRequests = acceptedOutgoingSplits(data.expenseSplitRequests?.outgoing ?? []);

    const candidates: NotificationFeedItemDraft[] = [];
    const seen = new Set<string>();

    for (const { year, monthIndex } of monthsInHorizon(now, horizonDays)) {
        const gains = calendarWalletGains(data, {
            view: 'month',
            monthIndex,
            civilYear: year,
            now
        });
        const days = dayNumbersForUpcomingMonth(year, monthIndex, now);
        if (days.length === 0) continue;

        const byDay = buildMonthDayDetailItemsMap(
            data.userExpenses ?? [],
            gains,
            data.userAccounts ?? [],
            year,
            monthIndex,
            {
                includeCofrinhoOutflows: true,
                extrato: true,
                cashSaldo: false,
                splitRequests,
                allExpenses: data.userExpenses ?? [],
                userProfile: data.userProfile
            },
            days
        );

        for (const [day, rowItems] of byDay) {
            const dateKey = civilDateKey(year, monthIndex, day);
            if (dateKey < todayKey || dateKey > horizonEndKey) continue;
            for (const it of rowItems) {
                if (!it.pending) continue;
                if (it.kind === 'invoice') continue;
                const stableCore = `${dateKey}:${it.kind}:${it.id}`;
                if (seen.has(stableCore)) continue;
                seen.add(stableCore);

                const gid = it.kind === 'gain' ? bareGainId(it.id) : null;
                if (it.kind === 'gain') {
                    const raw = gid
                        ? (data.userGains ?? []).find((g) => String(g.id) === gid)
                        : null;
                    if (raw && !gainCountsAsIncome(raw)) continue;
                }

                const amount = Number(it.amount) || 0;
                const title = String(it.title || (it.kind === 'gain' ? 'Entrada prevista' : 'Saída pendente'));
                const nav =
                    it.kind === 'gain'
                        ? {
                              target: 'gain' as const,
                              ids: gid ? { gainId: gid } : {}
                          }
                        : {
                              target: 'expense' as const,
                              ids: {
                                  expenseId:
                                      String(it.id)
                                          .replace(/^exp-/, '')
                                          .split(':')
                                          .pop() ?? it.id
                              }
                          };

                candidates.push({
                    id: `commitment:${stableCore}`,
                    family: 'derived',
                    kind: it.kind === 'gain' ? 'upcoming_gain' : 'upcoming_expense',
                    role: 'commitment',
                    title,
                    body: `${formatPtBrDate(parseIsoDateKey(dateKey) ?? now)} · ${formatMoneyBrl(amount, currency)}`,
                    priority: 2,
                    createdAt: dateKey,
                    readState: 'not_applicable',
                    navigation: nav
                });
            }
        }
    }

    candidates.sort((a, b) => {
        if (a.createdAt !== b.createdAt) return a.createdAt.localeCompare(b.createdAt);
        return a.title.localeCompare(b.title);
    });

    return candidates.slice(0, limit);
}