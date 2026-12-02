import test from 'node:test';
import assert from 'node:assert/strict';
import {
    reconcileRecurrenceSeriesPeersForDisplay,
    recurrenceSeriesNeedsRepair
} from '../../../../motor/dinheiro/recurrence-series-reconcile.js';
import { movementCivilDate } from '../../../../motor/dinheiro/movement-date.js';
import { monthKeyFromDate } from '../../../../motor/dinheiro/finance-preferences.js';

test('reconcile: remove fantasma 2025 e dez/2026 pendente', () => {
    const mk = (y, m, day) => ({ seconds: Math.floor(new Date(y, m - 1, day, 12, 0, 0, 0).getTime() / 1000) });
    const peers = [];
    for (let m = 1; m <= 11; m++) {
        peers.push({
            id: `e-${m}`,
            description: 'Bruna',
            amount: 200,
            accountId: 'b1',
            date: mk(2026, m, 2),
            isPaid: true
        });
    }
    peers.push({
        id: 'e-ghost',
        description: 'Bruna',
        amount: 200,
        accountId: 'b1',
        date: mk(2025, 1, 1),
        isPaid: false
    });

    assert.equal(recurrenceSeriesNeedsRepair(peers), true);
    const plan = reconcileRecurrenceSeriesPeersForDisplay(peers);
    assert.equal(plan.length, 12);
    const keys = plan.map((r) => monthKeyFromDate(movementCivilDate(r.expense.date)));
    assert.equal(keys[0], '2026-01');
    assert.equal(keys[11], '2026-12');
    assert.ok(!keys.includes('2025-01'));
    assert.equal(plan[11].synthetic, true);
    assert.equal(plan[11].expense.isPaid, false);
});