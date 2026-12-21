import type {
    CanonicalExpenseLine,
    CanonicalGainLine
} from '../../../../platform/finance-canonical/src/frentes/presentation/financeCanonicalLedger.ts';
import type { FinanceData, Movement } from '../../lib/types/finance';

function parseAmount(s: string): number {
    const cleaned = String(s ?? '')
        .replace(/\s/g, '')
        .replace(/R\$\s?/i, '')
        .replace(/\./g, '')
        .replace(',', '.');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
}

function isoToMovementDate(iso: string | null | undefined): Movement['date'] {
    const d = String(iso ?? '').trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return undefined;
    return { seconds: Math.floor(new Date(`${d}T12:00:00`).getTime() / 1000) };
}

export function mapCanonicalGainLineToMovement(line: CanonicalGainLine): Movement & {
    __syntheticExpectedSplit?: boolean;
    userId?: string;
} {
    const dateIso =
        line.dates.settlement ??
        line.dates.competence ??
        null;
    return {
        id: line.id,
        amount: parseAmount(line.amount),
        description: line.description ?? undefined,
        category: line.category,
        subcategory: line.subcategory ?? undefined,
        accountId: line.accountId ?? undefined,
        date: isoToMovementDate(dateIso),
        isPaid: line.payment.isPaid,
        isFixed: line.fixedCategory,
        recurringMonthly: line.recurringMonthly,
        installmentCount: line.installmentCount ?? undefined,
        relatedExpenseId: line.relatedExpenseId ?? undefined,
        ...(line.syntheticExpectedSplit ? { __syntheticExpectedSplit: true } : {})
    };
}

export function mapCanonicalExpenseLineToMovement(line: CanonicalExpenseLine): Movement {
    const dateIso =
        line.dates.settlement ??
        line.dates.due ??
        line.dates.competence ??
        null;
    return {
        id: line.id,
        amount: parseAmount(line.amount),
        description: line.description ?? undefined,
        category: line.category ?? undefined,
        subcategory: line.subcategory ?? undefined,
        accountId: line.accountId ?? undefined,
        date: isoToMovementDate(dateIso),
        isPaid: line.payment.isPaid,
        recurringMonthly: line.recurringMonthly,
        installmentCount: line.installmentCount ?? undefined,
        isCofrinho: line.isCofrinho,
        isFixed: line.bucket === 'fixed'
    };
}

export function mergeGainFromStore(
    line: CanonicalGainLine,
    data: FinanceData
): Movement & { userId?: string; __syntheticExpectedSplit?: boolean } {
    const stored = data.userGains?.find((g) => g.id === line.id);
    if (stored) {
        return {
            ...stored,
            ...(line.syntheticExpectedSplit ? { __syntheticExpectedSplit: true } : {})
        };
    }
    return mapCanonicalGainLineToMovement(line);
}

export function mergeExpenseFromStore(line: CanonicalExpenseLine, data: FinanceData): Movement & { userId?: string } {
    const stored = data.userExpenses?.find((e) => e.id === line.id);
    if (stored) return stored as Movement & { userId?: string };
    return mapCanonicalExpenseLineToMovement(line);
}

export function flattenCanonicalExpenseLines(presentation: {
    outflows: { buckets: Record<string, { lines: CanonicalExpenseLine[] }> };
}): CanonicalExpenseLine[] {
    const b = presentation.outflows.buckets;
    return [
        ...(b.fixed?.lines ?? []),
        ...(b.invoices?.lines ?? []),
        ...(b.extras?.lines ?? []),
        ...(b.cofrinhos?.lines ?? [])
    ];
}