import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    resolveAirportLabelFromQuery,
    searchAirportsCatalog
} from '../../../../motor/viagens/airports-catalog.js';

test('searchAirportsCatalog finds Bruxelas', () => {
    const hits = searchAirportsCatalog('bruxelas', 3);
    assert.ok(hits.some((h) => h.iata === 'BRU'));
});

test('resolveAirportLabelFromQuery normalizes bruxelas', () => {
    assert.equal(resolveAirportLabelFromQuery('bruxelas'), 'Bruxelas (BRU)');
});

test('searchAirportsCatalog finds Praga by city, English and IATA', () => {
    assert.equal(searchAirportsCatalog('praga', 3)[0]?.iata, 'PRG');
    assert.equal(searchAirportsCatalog('prague', 3)[0]?.iata, 'PRG');
    assert.equal(searchAirportsCatalog('prg', 3)[0]?.iata, 'PRG');
    assert.equal(resolveAirportLabelFromQuery('praga'), 'Praga (PRG)');
    assert.equal(resolveAirportLabelFromQuery('Prague'), 'Praga (PRG)');
});