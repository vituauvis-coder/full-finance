import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    daysInCivilMonth,
    parseCanonicalCivilPeriod
} from '../../../../front/src/frentes/presentation/canonicalPeriod.ts';

test('month-1 … month-12 → monthIndex 0–11 e internalPeriod month-0 … month-11', () => {
    for (let civil = 1; civil <= 12; civil++) {
        const p = parseCanonicalCivilPeriod(`month-${civil}`);
        assert.ok(p, `month-${civil}`);
        assert.equal(p.civilMonth, civil);
        assert.equal(p.monthIndex, civil - 1);
        assert.equal(p.internalPeriod, `month-${civil - 1}`);
        assert.equal(p.externalPeriod, `month-${civil}`);
    }
});

test('month-0 e month-13 são inválidos', () => {
    assert.equal(parseCanonicalCivilPeriod('month-0'), null);
    assert.equal(parseCanonicalCivilPeriod('month-13'), null);
    assert.equal(parseCanonicalCivilPeriod('year'), null);
});

test('dezembro e novembro não colidem', () => {
    const nov = parseCanonicalCivilPeriod('month-11');
    const dez = parseCanonicalCivilPeriod('month-12');
    assert.equal(nov.monthIndex, 10);
    assert.equal(dez.monthIndex, 11);
});

test('janeiro/2027 com throughDay limitado ao mês civil', () => {
    const jan = parseCanonicalCivilPeriod('month-1');
    assert.equal(daysInCivilMonth(2027, jan.monthIndex), 31);
    const feb = parseCanonicalCivilPeriod('month-2');
    assert.equal(daysInCivilMonth(2027, feb.monthIndex), 28);
    assert.equal(daysInCivilMonth(2028, feb.monthIndex), 29);
});