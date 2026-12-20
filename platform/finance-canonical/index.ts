/**
 * Entrada da camada compartilhada (Fase 4).
 * Reexporta o builder homologado; dependências transitivas entram no bundle dist/.
 */
export {
    buildFinanceCanonicalPresentation,
    buildFinanceCanonicalPresentationReferenceChecks,
    FINANCE_CANONICAL_PRESENTATION_VERSION,
    type BuildFinanceCanonicalPresentationParams,
    type FinanceCanonicalPresentation
} from '../../front/src/frentes/presentation/financeCanonicalPresentation.ts';

export {
    compareWebDashboardToCanonicalPresentation
} from '../../front/src/frentes/presentation/financeCanonicalWebParity.ts';