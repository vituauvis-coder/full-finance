import assert from 'node:assert/strict';
import { test } from 'node:test';
import { movementCivilDayFromField } from '../../../../front/src/frentes/presentation/canonicalMovementDates.ts';

test('movementCivilDayFromField: objeto { seconds } (payload remoto)', () => {
    const seconds = Math.floor(new Date(2026, 11, 15, 14, 30, 0, 0).getTime() / 1000);
    const day = movementCivilDayFromField({ seconds, nanoseconds: 0 });
    assert.equal(day.dataAvailable, true);
    assert.equal(day.iso, '2026-12-15');
});

test('movementCivilDayFromField: literal YYYY-MM-DD', () => {
    const day = movementCivilDayFromField('2026-03-10');
    assert.equal(day.dataAvailable, true);
    assert.equal(day.iso, '2026-03-10');
});

test('movementCivilDayFromField: objeto opaco sem data civil', () => {
    const day = movementCivilDayFromField({ foo: 'bar' });
    assert.equal(day.dataAvailable, false);
    assert.equal(day.iso, null);
});