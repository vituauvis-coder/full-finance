import {
    buildFinanceDataPayloadReadOnly,
    buildFinanceDataPayloadReadOnlyInContext
} from '../finance-data-bundle.js';
import {
    buildFinanceCanonicalPresentationFromBundle,
    buildCofrinhoReadPresentationFromBundle,
    buildFinanceCalendarReadPresentationFromBundle,
    buildFinanceWalletReadPresentationFromBundle,
    buildFinanceInvoicesReadPresentationFromBundle,
    buildFinanceFluxReadPresentationFromBundle,
    parseFinanceFluxReadQuery,
    buildFinanceNotificationsReadPresentationFromBundle,
    buildNotificationsReadParamsFromQuery
} from '../finance-canonical-loader.js';
import { withReadOnlyTransaction } from '../db.js';
import {
    getTripForUserReadOnly,
    listTripsForUserReadOnly
} from '../trips-repository.js';
import { listTripFinanceMovementsReadOnly } from '../trip-finance-household.js';
import {
    enrichTripSummary,
    sortedTrips,
    visits
} from '../../motor/viagens/trips-engine.js';
import { snapshots, winner } from '../../motor/viagens/trip-scenario-engine.js';
import { normalizeTrip } from '../../motor/viagens/trips-engine.js';

export function registerFinanceReadOnlyRoutes(app, { requireAuth }) {
    app.get('/api/data/core/read-only', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            res.json(await buildFinanceDataPayloadReadOnly(uid));
        } catch (e) {
            console.error('GET /api/data/core/read-only', e);
            res.status(500).json({ error: e.message || 'Erro ao carregar dados' });
        }
    });

    /**
     * Indicadores financeiros canônicos (Fase A — Sprint 04.4B.2).
     * Query: period=month-12&civilYear=2026&throughDay=20 (throughDay opcional).
     */
    app.get('/api/finance/presentation/read-only', requireAuth, async (req, res) => {
        try {
            const uid = req.session.userId;
            const period = String(req.query.period || 'month-12').trim();
            const civilYear = parseInt(String(req.query.civilYear || new Date().getFullYear()), 10);
            const throughDayRaw = req.query.throughDay;
            const throughDay =
                throughDayRaw == null || throughDayRaw === ''
                    ? undefined
                    : parseInt(String(throughDayRaw), 10);
            if (!Number.isFinite(civilYear) || civilYear < 1970 || civilYear > 2100) {
                return res.status(400).json({ error: 'civilYear inválido' });
            }
            if (!/^month-\d{1,2}$/.test(period)) {
                return res.status(400).json({ error: 'period inválido (use month-N)' });
            }
            const monthN = parseInt(period.slice(6), 10);
            if (monthN < 1 || monthN > 12) {
                return res.status(400).json({ error: 'period inválido (mês 1–12)' });
            }
            if (throughDay != null && (!Number.isFinite(throughDay) || throughDay < 1 || throughDay > 31)) {
                return res.status(400).json({ error: 'throughDay inválido' });
            }
            const bundle = await buildFinanceDataPayloadReadOnly(uid);
            const presentation = await buildFinanceCanonicalPresentationFromBundle(bundle, {
                period,
                civilYear,
                throughDay
            });
            res.json({
                presentation,
                readOnlyMeta: bundle.readOnlyMeta ?? null
            });
        } catch (e) {
            console.error('GET /api/finance/presentation/read-only', e);
            res.status(500).json({ error: e.message || 'Erro ao montar apresentação financeira' });
        }
    });

    /**
     * Fase 5.1 — Cofrinhos read-only (motores compartilhados; escopo de despesas = utilizador).
     * Query: throughYearMonth=YYYY-MM (opcional, default 9999-12).
     */
    app.get('/api/finance/cofrinhos/read-only', requireAuth, async (req, res) => {
        try {
            const uid = String(req.session.userId ?? '').trim();
            if (!uid) {
                return res.status(401).json({ error: 'Não autenticado' });
            }
            const throughYearMonth = String(req.query.throughYearMonth || '9999-12').trim();
            const throughMatch = throughYearMonth.match(/^(\d{4})-(\d{2})$/);
            if (!throughMatch) {
                return res.status(400).json({ error: 'throughYearMonth inválido (YYYY-MM)' });
            }
            const throughMonth = parseInt(throughMatch[2], 10);
            if (throughMonth < 1 || throughMonth > 12) {
                return res.status(400).json({ error: 'throughYearMonth inválido (mês 01–12)' });
            }
            const chartYear = req.query.chartYear;
            const goalYear = req.query.goalYear;
            const payload = await withReadOnlyTransaction(async () => {
                const bundle = await buildFinanceDataPayloadReadOnlyInContext(uid);
                const tripIds = [
                    ...new Set(
                        (bundle.cofrinhoBuckets ?? [])
                            .map((b) => String(b.tripId ?? '').trim())
                            .filter(Boolean)
                    )
                ];
                const tripFinanceByTripId = {};
                for (const tripId of tripIds) {
                    try {
                        const view = await listTripFinanceMovementsReadOnly(uid, tripId);
                        tripFinanceByTripId[tripId] = { lines: view.lines ?? [] };
                    } catch (tripErr) {
                        if (tripErr.statusCode === 404) {
                            tripFinanceByTripId[tripId] = null;
                            continue;
                        }
                        throw tripErr;
                    }
                }
                const presentation = await buildCofrinhoReadPresentationFromBundle(bundle, {
                    userId: uid,
                    throughYearMonth,
                    chartYear: chartYear != null && chartYear !== '' ? Number(chartYear) : undefined,
                    goalYear: goalYear != null && goalYear !== '' ? Number(goalYear) : undefined,
                    tripFinanceByTripId,
                    officialTripFinanceOnly: true
                });
                return { presentation, readOnlyMeta: bundle.readOnlyMeta ?? null };
            });
            res.json(payload);
        } catch (e) {
            const msg = e.message || 'Erro ao montar leitura Cofrinhos';
            if (/inválido|obrigatório/i.test(msg)) {
                return res.status(400).json({ error: msg });
            }
            console.error('GET /api/finance/cofrinhos/read-only', e);
            res.status(500).json({ error: msg });
        }
    });

    /**
     * Fase 5.2 — Calendário financeiro read-only (heatmap / detalhe civil).
     * Query: period=month-12|civil-year&civilYear=2026&throughDay=&view=month|year&detailDay=&semantics=cashFlow|cashSaldo|extrato
     * Fase 5.5: includeLedger=1&ledgerScope=day|month|year&ledgerDay= (opcional; ledger só quando includeLedger=1)
     */
    app.get('/api/finance/calendar/read-only', requireAuth, async (req, res) => {
        try {
            const uid = String(req.session.userId ?? '').trim();
            if (!uid) {
                return res.status(401).json({ error: 'Não autenticado' });
            }
            const period = String(req.query.period || 'month-12').trim();
            const civilYear = parseInt(String(req.query.civilYear || new Date().getFullYear()), 10);
            if (!Number.isFinite(civilYear) || civilYear < 1970 || civilYear > 2100) {
                return res.status(400).json({ error: 'civilYear inválido' });
            }
            const view = String(req.query.view || 'month').trim();
            const semantics = String(req.query.semantics || 'cashFlow').trim();
            const throughDayRaw = req.query.throughDay;
            const throughDay =
                throughDayRaw == null || throughDayRaw === ''
                    ? undefined
                    : parseInt(String(throughDayRaw), 10);
            const detailDayRaw = req.query.detailDay;
            const detailDay =
                detailDayRaw == null || detailDayRaw === ''
                    ? undefined
                    : parseInt(String(detailDayRaw), 10);
            const includeLedgerRaw = String(req.query.includeLedger ?? '').trim();
            const includeLedger =
                includeLedgerRaw === '1' ||
                includeLedgerRaw.toLowerCase() === 'true' ||
                includeLedgerRaw.toLowerCase() === 'yes';
            const ledgerScope = String(req.query.ledgerScope || 'month').trim();
            const ledgerDayRaw = req.query.ledgerDay;
            const ledgerDay =
                ledgerDayRaw == null || ledgerDayRaw === ''
                    ? undefined
                    : parseInt(String(ledgerDayRaw), 10);

            const timingEnabled =
                String(process.env.FINANCE_CALENDAR_TIMING ?? '').trim() === '1' ||
                process.env.NODE_ENV !== 'production';
            const routeTiming = timingEnabled ? {} : null;
            const payload = await withReadOnlyTransaction(async () => {
                const bundleT0 = Date.now();
                const bundle = await buildFinanceDataPayloadReadOnlyInContext(uid);
                if (routeTiming) routeTiming.bundleDbMs = Date.now() - bundleT0;

                const presT0 = Date.now();
                const presentation = await buildFinanceCalendarReadPresentationFromBundle(bundle, {
                    period,
                    civilYear,
                    throughDay,
                    view,
                    detailDay,
                    semantics,
                    includeLedger,
                    ledgerScope,
                    ledgerDay
                });
                if (routeTiming) {
                    routeTiming.presentationMs = Date.now() - presT0;
                    if (presentation?.meta?.perf) {
                        routeTiming.motor = presentation.meta.perf;
                    }
                }
                return { presentation, readOnlyMeta: bundle.readOnlyMeta ?? null };
            });
            if (routeTiming) {
                routeTiming.totalMs = routeTiming.bundleDbMs + routeTiming.presentationMs;
                routeTiming.period = period;
                routeTiming.civilYear = civilYear;
                routeTiming.includeLedger = includeLedger;
            }
            if (routeTiming) {
                const s0 = Date.now();
                const body = JSON.stringify(payload);
                routeTiming.serializeMs = Date.now() - s0;
                routeTiming.payloadBytes = body.length;
                console.info('calendar-read-only-timing', routeTiming);
                res.setHeader('Content-Type', 'application/json');
                return res.send(body);
            }
            res.json(payload);
        } catch (e) {
            const msg = e.message || 'Erro ao montar calendário financeiro';
            if (/inválido|obrigatório|fora do mês/i.test(msg)) {
                return res.status(400).json({ error: msg });
            }
            console.error('GET /api/finance/calendar/read-only', e);
            res.status(500).json({ error: msg });
        }
    });

    /**
     * Fase 5.3 — Carteira read-only (grupos + facets + KPIs; motores walletCatalog* / walletSummaryStats).
     * Query: period=month-12&civilYear=2026&throughDay= (opcional).
     */
    app.get('/api/finance/wallet/read-only', requireAuth, async (req, res) => {
        try {
            const uid = String(req.session.userId ?? '').trim();
            if (!uid) {
                return res.status(401).json({ error: 'Não autenticado' });
            }
            const period = String(req.query.period || 'month-12').trim();
            const civilYear = parseInt(String(req.query.civilYear || new Date().getFullYear()), 10);
            const throughDayRaw = req.query.throughDay;
            const throughDay =
                throughDayRaw == null || throughDayRaw === ''
                    ? undefined
                    : parseInt(String(throughDayRaw), 10);

            const payload = await withReadOnlyTransaction(async () => {
                const bundle = await buildFinanceDataPayloadReadOnlyInContext(uid);
                const presentation = await buildFinanceWalletReadPresentationFromBundle(bundle, {
                    period,
                    civilYear,
                    throughDay
                });
                return { presentation, readOnlyMeta: bundle.readOnlyMeta ?? null };
            });
            res.json(payload);
        } catch (e) {
            const msg = e.message || 'Erro ao montar carteira financeira';
            if (/inválido|obrigatório/i.test(msg)) {
                return res.status(400).json({ error: msg });
            }
            console.error('GET /api/finance/wallet/read-only', e);
            res.status(500).json({ error: msg });
        }
    });

    /**
     * Fase 5.4 — Faturas e parcelas read-only (bundles + compras + cronograma de parcelas).
     * Query: period=month-12&civilYear=2026&throughDay= (opcional; throughDay só em meta).
     */
    app.get('/api/finance/invoices/read-only', requireAuth, async (req, res) => {
        try {
            const uid = String(req.session.userId ?? '').trim();
            if (!uid) {
                return res.status(401).json({ error: 'Não autenticado' });
            }
            const period = String(req.query.period || 'month-12').trim();
            const civilYear = parseInt(String(req.query.civilYear || new Date().getFullYear()), 10);
            const throughDayRaw = req.query.throughDay;
            const throughDay =
                throughDayRaw == null || throughDayRaw === ''
                    ? undefined
                    : parseInt(String(throughDayRaw), 10);

            const payload = await withReadOnlyTransaction(async () => {
                const bundle = await buildFinanceDataPayloadReadOnlyInContext(uid);
                const presentation = await buildFinanceInvoicesReadPresentationFromBundle(bundle, {
                    period,
                    civilYear,
                    throughDay
                });
                return { presentation, readOnlyMeta: bundle.readOnlyMeta ?? null };
            });
            res.json(payload);
        } catch (e) {
            const msg = e.message || 'Erro ao montar leitura de faturas';
            if (/inválido|obrigatório/i.test(msg)) {
                return res.status(400).json({ error: msg });
            }
            console.error('GET /api/finance/invoices/read-only', e);
            res.status(500).json({ error: msg });
        }
    });

    /**
     * Fase 5.6 — Gráficos e fluxos read-only v1.
     * Query: scope=year|month&civilYear=2026&period=month-12 (month)&throughDay=&includeBalanceSeries=0|1
     */
    app.get('/api/finance/flux/read-only', requireAuth, async (req, res) => {
        try {
            const uid = String(req.session.userId ?? '').trim();
            if (!uid) {
                return res.status(401).json({ error: 'Não autenticado' });
            }
            let fluxParams;
            try {
                fluxParams = await parseFinanceFluxReadQuery(req.query);
            } catch (e) {
                const msg = e.message || 'Parâmetros inválidos';
                if (/inválido|obrigatório|scope|válido/i.test(msg)) {
                    return res.status(400).json({ error: msg });
                }
                throw e;
            }

            const timingEnabled =
                String(process.env.FINANCE_FLUX_TIMING ?? '').trim() === '1' ||
                process.env.NODE_ENV !== 'production';
            const routeTiming = timingEnabled ? {} : null;

            const payload = await withReadOnlyTransaction(async () => {
                const bundleT0 = Date.now();
                const bundle = await buildFinanceDataPayloadReadOnlyInContext(uid);
                if (routeTiming) routeTiming.bundleDbMs = Date.now() - bundleT0;

                const presT0 = Date.now();
                const presentation = await buildFinanceFluxReadPresentationFromBundle(bundle, fluxParams);
                if (routeTiming) {
                    routeTiming.presentationMs = Date.now() - presT0;
                    if (presentation?.meta?.perf) {
                        routeTiming.motor = presentation.meta.perf;
                    }
                }
                return { presentation, readOnlyMeta: bundle.readOnlyMeta ?? null };
            });
            if (routeTiming) {
                routeTiming.totalMs = routeTiming.bundleDbMs + routeTiming.presentationMs;
                routeTiming.scope = fluxParams.scope;
                routeTiming.civilYear = fluxParams.civilYear;
                routeTiming.includeBalanceSeries = fluxParams.includeBalanceSeries === true;
            }
            if (routeTiming) {
                const s0 = Date.now();
                const body = JSON.stringify(payload);
                routeTiming.serializeMs = Date.now() - s0;
                routeTiming.payloadBytes = body.length;
                console.info('flux-read-only-timing', routeTiming);
                res.setHeader('Content-Type', 'application/json');
                return res.send(body);
            }
            res.json(payload);
        } catch (e) {
            const msg = e.message || 'Erro ao montar leitura de fluxo financeiro';
            if (/inválido|obrigatório|scope/i.test(msg)) {
                return res.status(400).json({ error: msg });
            }
            console.error('GET /api/finance/flux/read-only', e);
            res.status(500).json({ error: msg });
        }
    });

    /**
     * Fase 5.7 — Notificações e compromissos read-only v1.
     * Query: horizonDays=14&includeUpcoming=1&upcomingLimit=4
     * referenceAt=ISO (somente com FINANCE_ALLOW_TEST_CLOCK=1 — homolog/testes).
     */
    app.get('/api/finance/notifications/read-only', requireAuth, async (req, res) => {
        try {
            const uid = String(req.session.userId ?? '').trim();
            if (!uid) {
                return res.status(401).json({ error: 'Não autenticado' });
            }
            let notifParams;
            try {
                notifParams = await buildNotificationsReadParamsFromQuery(req.query);
            } catch (e) {
                return res.status(400).json({ error: e.message || 'Parâmetros inválidos' });
            }
            if (
                notifParams.now &&
                (process.env.FINANCE_ALLOW_TEST_CLOCK !== '1' || process.env.NODE_ENV === 'production')
            ) {
                return res.status(400).json({ error: 'referenceAt não permitido' });
            }

            const timingEnabled =
                String(process.env.FINANCE_NOTIFICATIONS_TIMING ?? '').trim() === '1' ||
                process.env.NODE_ENV !== 'production';
            const routeTiming = timingEnabled ? {} : null;

            const payload = await withReadOnlyTransaction(async () => {
                const bundleT0 = Date.now();
                const bundle = await buildFinanceDataPayloadReadOnlyInContext(uid);
                if (routeTiming) routeTiming.bundleDbMs = Date.now() - bundleT0;

                const presT0 = Date.now();
                const presentation = await buildFinanceNotificationsReadPresentationFromBundle(bundle, {
                    ...notifParams,
                    includeLegacySpendingAlerts:
                        process.env.FINANCE_NOTIFICATIONS_LEGACY_SPENDING === '1'
                });
                if (routeTiming) {
                    routeTiming.presentationMs = Date.now() - presT0;
                    if (presentation?.meta?.perf) {
                        routeTiming.motor = presentation.meta.perf;
                    }
                }
                return { presentation, readOnlyMeta: bundle.readOnlyMeta ?? null };
            });

            if (routeTiming) {
                routeTiming.totalMs = (routeTiming.bundleDbMs ?? 0) + (routeTiming.presentationMs ?? 0);
            }
            if (routeTiming && process.env.FINANCE_NOTIFICATIONS_TIMING === '1') {
                const s0 = Date.now();
                const body = JSON.stringify(payload);
                routeTiming.serializeMs = Date.now() - s0;
                routeTiming.payloadBytes = body.length;
                console.info('notifications-read-only-timing', routeTiming);
                res.setHeader('Content-Type', 'application/json');
                return res.send(body);
            }
            res.json(payload);
        } catch (e) {
            const msg = e.message || 'Erro ao montar leitura de notificações';
            if (/inválido|obrigatório/i.test(msg)) {
                return res.status(400).json({ error: msg });
            }
            console.error('GET /api/finance/notifications/read-only', e);
            res.status(500).json({ error: msg });
        }
    });

    app.get('/api/trips/read-only', requireAuth, async (req, res) => {
        try {
            const rows = await withReadOnlyTransaction(() =>
                listTripsForUserReadOnly(req.session.userId)
            );
            const trips = sortedTrips(rows).map((row) => enrichTripSummary(row));
            res.json({ trips, visits: visits(rows) });
        } catch (e) {
            console.error('GET /api/trips/read-only', e);
            res.status(500).json({ error: 'Erro ao listar viagens' });
        }
    });

    app.get('/api/trips/:id/read-only', requireAuth, async (req, res) => {
        try {
            const payload = await withReadOnlyTransaction(async () => {
                const row = await getTripForUserReadOnly(req.session.userId, req.params.id);
                if (!row) return null;
                const trip = normalizeTrip(row);
                const timeScenarios = trip.payload?.timeScenarios ?? trip.payload?.time_scenarios ?? [];
                const scenarioSnaps = snapshots(timeScenarios);
                let financeMovements;
                try {
                    financeMovements = await listTripFinanceMovementsReadOnly(
                        req.session.userId,
                        req.params.id
                    );
                } catch {
                    financeMovements = undefined;
                }
                return {
                    trip: enrichTripSummary(row),
                    scenarioSnapshots: scenarioSnaps,
                    scenarioWinnerId: winner(
                        scenarioSnaps,
                        trip.payload?.scenarioCriteria ?? trip.payload?.scenario_criteria ?? []
                    ),
                    financeMovements
                };
            });
            if (!payload) return res.status(404).json({ error: 'Não encontrada' });
            res.json(payload);
        } catch (e) {
            console.error('GET /api/trips/:id/read-only', e);
            res.status(500).json({ error: 'Erro ao carregar viagem' });
        }
    });

    app.get('/api/trips/:id/finance-movements/read-only', requireAuth, async (req, res) => {
        try {
            const view = await withReadOnlyTransaction(() =>
                listTripFinanceMovementsReadOnly(req.session.userId, req.params.id)
            );
            res.json({ movements: view.lines, totals: view.totals, cofrinho: view.cofrinho });
        } catch (e) {
            if (e.statusCode === 404) return res.status(404).json({ error: e.message });
            console.error('GET /api/trips/:id/finance-movements/read-only', e);
            res.status(500).json({ error: 'Erro ao listar movimentos da viagem' });
        }
    });
}
