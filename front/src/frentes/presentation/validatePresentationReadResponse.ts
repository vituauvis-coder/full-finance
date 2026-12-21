import { FINANCE_CANONICAL_PRESENTATION_VERSION } from '../../../../platform/finance-canonical/src/frentes/presentation/financeCanonicalPresentation.ts';
import type { FinanceCanonicalPresentation } from './presentationReadTypes';
import type { WebToApiPresentationQuery } from './presentationCivilPeriod';

export class PresentationReadValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'PresentationReadValidationError';
    }
}

export function assertPresentationReadMatchesQuery(
    pres: FinanceCanonicalPresentation,
    expected: WebToApiPresentationQuery,
    throughDay?: number
) {
    if (pres.meta.version !== FINANCE_CANONICAL_PRESENTATION_VERSION) {
        throw new PresentationReadValidationError(
            `Versão presentation ${pres.meta.version} ≠ ${FINANCE_CANONICAL_PRESENTATION_VERSION}`
        );
    }
    if (String(pres.meta.period).trim() !== expected.apiPeriod) {
        throw new PresentationReadValidationError(
            `Competência period ${pres.meta.period} ≠ ${expected.apiPeriod}`
        );
    }
    if (pres.meta.civilYear !== expected.civilYear) {
        throw new PresentationReadValidationError(
            `Competência civilYear ${pres.meta.civilYear} ≠ ${expected.civilYear}`
        );
    }
    if (pres.meta.civilMonth !== expected.civilMonth) {
        throw new PresentationReadValidationError(
            `Competência civilMonth ${pres.meta.civilMonth} ≠ ${expected.civilMonth}`
        );
    }
    if (pres.meta.monthIndex !== expected.monthIndex) {
        throw new PresentationReadValidationError(
            `Competência monthIndex ${pres.meta.monthIndex} ≠ ${expected.monthIndex}`
        );
    }
    if (throughDay != null && pres.meta.throughDay !== throughDay) {
        throw new PresentationReadValidationError(
            `throughDay ${pres.meta.throughDay} ≠ ${throughDay}`
        );
    }
}