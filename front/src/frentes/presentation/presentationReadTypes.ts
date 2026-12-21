import type { FinanceCanonicalPresentation } from '../../../../platform/finance-canonical/src/frentes/presentation/financeCanonicalPresentation.ts';

export type { FinanceCanonicalPresentation };

export type PresentationReadApiBody = {
    presentation: FinanceCanonicalPresentation;
    readOnlyMeta?: unknown;
};

export type PresentationReadQuery = {
    period: string;
    civilYear: number;
    throughDay?: number;
};