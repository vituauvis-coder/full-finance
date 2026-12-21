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
} from './src/frentes/presentation/financeCanonicalPresentation.ts';

export {
    compareWebDashboardToCanonicalPresentation
} from './src/frentes/presentation/financeCanonicalWebParity.ts';

export {
    buildCofrinhoReadPresentation,
    COFRINHO_READ_PRESENTATION_VERSION,
    type BuildCofrinhoReadParams,
    type CofrinhoReadPresentation
} from './src/frentes/cofrinho/cofrinhoReadPresentation.ts';

export {
    buildFinanceCalendarReadPresentation,
    FINANCE_CALENDAR_READ_PRESENTATION_VERSION,
    type BuildFinanceCalendarReadParams,
    type FinanceCalendarReadPresentation
} from './src/frentes/calendar/financeCalendarReadPresentation.ts';

export {
    buildFinanceStatementLedgerPresentation,
    FINANCE_STATEMENT_LEDGER_PRESENTATION_VERSION,
    type BuildFinanceStatementLedgerParams
} from './src/frentes/statement/financeStatementLedgerPresentation.ts';

export { calendarWalletGains } from './src/frentes/calendar/calendarWalletGains.ts';

export {
    buildFinanceWalletReadPresentation,
    serializeWalletReadFacet,
    FINANCE_WALLET_READ_PRESENTATION_VERSION,
    type BuildFinanceWalletReadParams,
    type FinanceWalletReadPresentation,
    type WalletReadFacet
} from './src/frentes/wallet/financeWalletReadPresentation.ts';

export {
    buildFinanceInvoicesReadPresentation,
    FINANCE_INVOICES_READ_PRESENTATION_VERSION,
    type BuildFinanceInvoicesReadParams,
    type FinanceInvoicesReadPresentation
} from './src/frentes/invoices/financeInvoicesReadPresentation.ts';

export {
    buildFinanceFluxReadPresentation,
    FINANCE_FLUX_READ_PRESENTATION_VERSION,
    type FinanceFluxReadPresentation
} from './src/frentes/flux/financeFluxReadPresentation.ts';

export {
    buildFinanceNotificationsReadPresentation,
    FINANCE_NOTIFICATIONS_READ_PRESENTATION_VERSION,
    type FinanceNotificationsReadPresentation
} from './src/frentes/notifications/financeNotificationsReadPresentation.ts';

export {
    buildNotificationsReadParamsFromQuery,
    type BuildFinanceNotificationsReadParams
} from './src/frentes/notifications/financeNotificationsReadParams.ts';

export {
    civilDateKeyFromInstant,
    civilDateKeyFromField,
    civilMonthsInHorizon
} from './src/frentes/notifications/notificationCivilTime.ts';

export {
    buildInvoiceDueAlerts,
    buildParcelDueAlertsFromInvoicesInHorizon
} from './src/frentes/notifications/notificationsInvoiceHorizon.ts';

export {
    buildFluxReadParamsFromQuery,
    parseFluxReadScope,
    type BuildFinanceFluxReadParams
} from './src/frentes/flux/financeFluxReadParams.ts';

export {
    buildYearFluxSeries,
    buildSelectedMonthDailySeries
} from './src/frentes/dashboard/domain/fluxSeries.ts';

export {
    gainsWithSyntheticExpectedSplits,
    gainsForChartBalanceProjection
} from './src/frentes/dashboard/domain/syntheticSplitGains.ts';
export { acceptedOutgoingSplits } from './src/frentes/dashboard/domain/splitRequestsForBalance.ts';