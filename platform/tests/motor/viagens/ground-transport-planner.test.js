import test from 'node:test';
import assert from 'node:assert/strict';
import {
    contractedBrl,
    estimatedBrl,
    groundTransportPlannerSnapshot,
    groundTransportScope
} from '../../../../motor/viagens/ground-transport-planner.js';
import { spent } from '../../../../motor/viagens/trips-engine.js';
import { expensesSpent } from '../../../../motor/viagens/trips-engine.js';

test('registro legado sem scope permanece sem classificação automática', () => {
    assert.equal(groundTransportScope({ id: 'train-1', kind: 'train' }), null);
    assert.equal(groundTransportScope({ id: 'x', scope: 'intercity' }), 'intercity');
});

test('estimativa individual em moeda estrangeira usa o câmbio gravado', () => {
    const item = {
        estimatedAmount: 100,
        currency: 'CNY',
        fxRate: 0.8,
        amountMode: 'individual',
        passengers: 2,
        amount: 0
    };
    assert.equal(estimatedBrl(item), 160);
});

test('legado com amount continua em reais e não lê estimatedAmount ausente', () => {
    assert.equal(estimatedBrl({ amount: 45.5 }), 45.5);
});

test('valor contratado entra no item descoberto quando existe', () => {
    assert.equal(
        contractedBrl({
            contractedAmount: 50,
            contractedCurrency: 'EUR',
            contractedFxRate: 6,
            amountMode: 'total',
            passengers: 2
        }),
        300
    );
});

test('projetado soma lançamentos da categoria e estimativas sem vínculo, uma vez', () => {
    const payload = {
        expenses: [
            { id: 'exp-1', category: 'transporte', amount: 400 },
            { id: 'exp-2', category: 'transporte', amount: 150 },
            { id: 'exp-food', category: 'comida', amount: 90 }
        ],
        ground_transports: [
            {
                id: 'linked',
                scope: 'intercity',
                estimatedAmount: 999,
                currency: 'BRL',
                amountMode: 'total',
                expenseId: 'exp-1',
                amount: 0
            },
            {
                id: 'open',
                scope: 'local',
                estimatedAmount: 80,
                currency: 'BRL',
                amountMode: 'total',
                amount: 0
            },
            { id: 'legacy-train', kind: 'train', amount: 0 }
        ]
    };
    const snap = groundTransportPlannerSnapshot({
        payload,
        budgetCaps: { transporte: 1000 },
        financeMovements: [{ tripExpenseId: 'exp-1', isPaid: true }]
    });
    assert.equal(snap.committed, 550);
    assert.equal(snap.uncovered, 80);
    assert.equal(snap.projected, 630);
    assert.equal(snap.margin, 370);
    assert.equal(snap.paid, 400);
    assert.equal(snap.estimated, 1079);
});

test('cálculo do planejador não muda spent nem expensesSpent', () => {
    const trip = {
        payload: {
            expenses: [{ id: 'e1', category: 'transporte', amount: 200 }],
            stays: [],
            ground_transports: [{ id: 'g1', amount: 0, estimatedAmount: 500, currency: 'BRL' }],
            legs: [{ id: 'leg-1', amount: 10 }]
        },
        budgetCaps: { transporte: 1000 }
    };
    groundTransportPlannerSnapshot({ payload: trip.payload, budgetCaps: trip.budgetCaps });
    assert.equal(expensesSpent(trip, { category: 'transporte' }), 200);
    assert.equal(spent(trip, { category: 'transporte' }), 200);
    assert.equal(trip.payload.legs[0].id, 'leg-1');
});
