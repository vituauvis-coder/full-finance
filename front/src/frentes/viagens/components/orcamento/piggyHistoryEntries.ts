import type { TripFinanceMovementLine } from '../../types';
import type { PiggyDeposit } from './orcamento-model';

export type PiggyHistoryEntry =
    | {
          kind: 'aporte';
          id: string;
          date: string;
          amount: number;
          authorName?: string;
      }
    | {
          kind: 'retirada';
          id: string;
          date: string;
          amount: number;
          description: string;
      };

function historyDateKey(raw?: string | null): string {
    return String(raw ?? '')
        .trim()
        .slice(0, 10);
}

export function buildPiggyHistoryEntries(
    deposits: PiggyDeposit[],
    retiradas: TripFinanceMovementLine[] = []
): PiggyHistoryEntry[] {
    const aportes: PiggyHistoryEntry[] = deposits.map((d) => ({
        kind: 'aporte',
        id: d.id,
        date: historyDateKey(d.recordedOn),
        amount: d.amount,
        authorName: d.authorName
    }));
    const saidas: PiggyHistoryEntry[] = retiradas.map((line) => ({
        kind: 'retirada',
        id: line.id,
        date: historyDateKey(line.date),
        amount: line.amount,
        description: line.description?.trim() || 'Retirada'
    }));
    return [...aportes, ...saidas].sort((a, b) => {
        const byDate = b.date.localeCompare(a.date);
        if (byDate !== 0) return byDate;
        if (a.kind !== b.kind) return a.kind === 'retirada' ? -1 : 1;
        return a.id.localeCompare(b.id);
    });
}
