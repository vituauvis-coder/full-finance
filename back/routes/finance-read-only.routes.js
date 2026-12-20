import { buildFinanceDataPayloadReadOnly } from '../finance-data-bundle.js';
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
