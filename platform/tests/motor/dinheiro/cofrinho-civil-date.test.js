import assert from 'node:assert/strict';
import test from 'node:test';
import {
    cofrinhoCivilDateIso,
    cofrinhoCivilYearMonth
} from '../../../../motor/dinheiro/cofrinho-civil-date.js';
import { buildCofrinhoMonthlyYieldEvents } from '../../../../motor/dinheiro/cofrinho-monthly-yield.js';

const EQUIV = [
    [new Date('2026-11-01T00:00:00.000Z'), '2026-11', '2026-11-01'],
    ['2026-11-01', '2026-11', '2026-11-01'],
    ['2026-11-01T00:00:00.000Z', '2026-11', '2026-11-01'],
    ['2027-01-01T00:00:00.000Z', '2027-01', '2027-01-01'],
    [new Date('2025-12-31T00:00:00.000Z'), '2025-12', '2025-12-31']
];

for (const tz of ['UTC', 'America/Recife']) {
    test(`cofrinhoCivilDateIso/Ym equivalentes (${tz})`, { env: { TZ: tz } }, () => {
        for (const [raw, ym, iso] of EQUIV) {
            assert.equal(cofrinhoCivilYearMonth(raw), ym, `YM ${String(raw)}`);
            assert.equal(cofrinhoCivilDateIso(raw), iso, `ISO ${String(raw)}`);
        }
        const events = buildCofrinhoMonthlyYieldEvents([
            {
                id: 's1',
                bucketId: 'b1',
                referenceMonth: '2026-11-01T00:00:00.000Z',
                principalAmount: 100,
                balanceWithYield: 103
            },
            {
                id: 's2',
                bucketId: 'b1',
                referenceMonth: '2026-11-01',
                principalAmount: 50,
                balanceWithYield: 52
            }
        ]);
        assert.equal(events.length, 1);
        assert.equal(events[0].yearMonth, '2026-11');
        assert.equal(events[0].amount, 5);
    });
}