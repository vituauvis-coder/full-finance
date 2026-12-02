import test from 'node:test';
import assert from 'node:assert/strict';
import { movementCivilDate } from '../../../../motor/dinheiro/movement-date.js';

test('movementCivilDate: DATE do postgres (meia-noite UTC) mantém o dia civil', () => {
    const db = new Date('2026-12-02T00:00:00.000Z');
    const civil = movementCivilDate(db);
    assert.equal(civil.getFullYear(), 2026);
    assert.equal(civil.getMonth(), 11);
    assert.equal(civil.getDate(), 2);
});

test('movementCivilDate: YYYY-MM-DD literal', () => {
    const civil = movementCivilDate('2026-02-02');
    assert.equal(civil.getFullYear(), 2026);
    assert.equal(civil.getMonth(), 1);
    assert.equal(civil.getDate(), 2);
});

test('movementCivilDate: objeto seconds (meio-dia Recife em epoch)', () => {
    const civil = movementCivilDate({ seconds: Math.floor(new Date(2026, 1, 2, 12, 0, 0, 0).getTime() / 1000) });
    assert.equal(civil.getFullYear(), 2026);
    assert.equal(civil.getMonth(), 1);
    assert.equal(civil.getDate(), 2);
});