import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterGainRowsForCivilYear } from '../../../../motor/dinheiro/gain-list-period.js';
import { sumProjectedGainsForCalendarMonth } from '../../../../motor/dinheiro/projected-gains.js';

import { gainsForChartBalanceProjection } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/syntheticSplitGains.ts';

test('sumProjectedGains com gains brutos ignora série projetada não persistida', () => {
    const gains = [
        { id: 'sal-1', amount: 5000, date: '2026-09-05', category: 'Salário', isPaid: true },
        { id: 'sal-2', amount: 5000, date: '2026-10-05', category: 'Salário', isPaid: true },
        { id: 'sal-3', amount: 5000, date: '2026-11-05', category: 'Salário', isPaid: true }
    ];
    const mo = {
        start: new Date(2027, 0, 1),
        end: new Date(2027, 0, 31, 23, 59, 59, 999)
    };
    const rawSum = sumProjectedGainsForCalendarMonth(mo, gains);
    assert.equal(rawSum, 0);

    const expanded = filterGainRowsForCivilYear(gains, 2027);
    const janRows = expanded.filter((g) => {
        const d = new Date(g.date);
        return d.getFullYear() === 2027 && d.getMonth() === 0;
    });
    assert.ok(janRows.length >= 1, 'filterGainRowsForCivilYear projeta jan/2027');
    const expandedSum = sumProjectedGainsForCalendarMonth(mo, expanded);
    assert.ok(expandedSum >= 5000);
});

test('gainsForChartBalanceProjection alinha série para saldo futuro', () => {
    const gains = [
        { id: 'sal-1', amount: 5000, date: '2026-09-05', category: 'Salário', isPaid: true, accountId: 'a1' },
        { id: 'sal-2', amount: 5000, date: '2026-10-05', category: 'Salário', isPaid: true, accountId: 'a1' },
        { id: 'sal-3', amount: 5000, date: '2026-11-05', category: 'Salário', isPaid: true, accountId: 'a1' }
    ];
    const accounts = [{ id: 'a1', type: 'conta_corrente', name: 'CC', balance: 0 }];
    const now = new Date(2026, 11, 20);
    const proj = gainsForChartBalanceProjection({
        civilYear: 2027,
        gains,
        expenses: [],
        accounts,
        now
    });
    const mo = { start: new Date(2027, 0, 1), end: new Date(2027, 0, 31, 23, 59, 59, 999) };
    assert.ok(sumProjectedGainsForCalendarMonth(mo, proj) >= 5000);
});