import type {
    CanonicalExpenseLine,
    CanonicalGainLine
} from '../../../../platform/finance-canonical/src/frentes/presentation/financeCanonicalLedger.ts';
import type { FinanceData, Movement } from '../../lib/types/finance';
import { parseCanonicalMoneyString } from './parseCanonicalMoney';

function isoToMovementDate(iso: string | null | undefined): Movement['date'] {
    const d = String(iso ?? '').trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return undefined;
    return { seconds: Math.floor(new Date(`${d}T12:00:00`).getTime() / 1000) };
}

export function mapCanonicalGainLineToMovement(line: CanonicalGainLine): Movement & {
    __syntheticExpectedSplit?: boolean;
    __canonicalDisplay?: true;
    userId?: string;
} {
    const dateIso =
        line.dates.settlement ??
        line.dates.competence ??
        null;
    return {
        id: line.id,
        amount: parseCanonicalMoneyString(line.amount),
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
        __canonicalDisplay: true,
        ...(line.syntheticExpectedSplit ? { __syntheticExpectedSplit: true } : {})
    };
}

export function mapCanonicalExpenseLineToMovement(line: CanonicalExpenseLine): Movement & {
    __canonicalDisplay?: true;
} {
    const dateIso =
        line.dates.settlement ??
        line.dates.due ??
        line.dates.competence ??
        null;
    return {
        id: line.id,
        amount: parseCanonicalMoneyString(line.amount),
        description: line.description ?? undefined,
        category: line.category ?? undefined,
        subcategory: line.subcategory ?? undefined,
        accountId: line.accountId ?? undefined,
        date: isoToMovementDate(dateIso),
        isPaid: line.payment.isPaid,
        recurringMonthly: line.recurringMonthly,
        installmentCount: line.installmentCount ?? undefined,
        isCofrinho: line.isCofrinho,
        isFixed: line.bucket === 'fixed',
        __canonicalDisplay: true
    };
}

/** Linha de tabela: valores/datas do contrato; metadados de persistência só para ações. */
export function mergeGainFromStore(
    line: CanonicalGainLine,
    data: FinanceData
): Movement & { userId?: string; __syntheticExpectedSplit?: boolean; __canonicalDisplay?: true } {
    const mapped = mapCanonicalGainLineToMovement(line);
    if (line.syntheticExpectedSplit) {
        return mapped;
    }
    const stored = data.userGains?.find((g) => g.id === line.id) as
        | (Movement & { userId?: string })
        | undefined;
    if (!stored) return mapped;
    return {
        ...mapped,
        userId: stored.userId
    };
}

export function mergeExpenseFromStore(
    line: CanonicalExpenseLine,
    data: FinanceData
): Movement & { userId?: string; __canonicalDisplay?: true } {
    const mapped = mapCanonicalExpenseLineToMovement(line);
    const stored = data.userExpenses?.find((e) => e.id === line.id) as
        | (Movement & { userId?: string })
        | undefined;
    if (!stored) return mapped;
    return {
        ...mapped,
        userId: stored.userId
    };
}

export function resolvePersistedGainForAction(
    row: Movement,
    data: FinanceData
): Movement | null {
    if ((row as Movement & { __syntheticExpectedSplit?: boolean }).__syntheticExpectedSplit) {
        return null;
    }
    return data.userGains?.find((g) => g.id === row.id) ?? null;
}

export function resolvePersistedExpenseForAction(
    row: Movement,
    data: FinanceData
): Movement | null {
    return data.userExpenses?.find((e) => e.id === row.id) ?? null;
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