import test from 'node:test';
import assert from 'node:assert/strict';
import {
    addFlightHop,
    applyFlightTripKind,
    connectionsCountLabel,
    duplicateFlightSimulation,
    googleFlightsSearchURLFromSim,
    normalizeFlightSimulation,
    simulationRouteSummary
} from '../../../../motor/viagens/flight-simulation.js';

test('legacy roundtrip still normalizes without hops', () => {
    const sim = normalizeFlightSimulation({
        origin: 'Recife (REC)',
        destination: 'Madri (MAD)',
        isRoundTrip: true,
        returnDepartsAt: '2026-05-20T18:00'
    });
    assert.equal(sim.tripKind, 'roundtrip');
    assert.equal(sim.hops.length, 2);
    assert.equal(sim.hops[1].origin, 'Madri (MAD)');
    assert.equal(sim.hops[1].destination, 'Recife (REC)');
    assert.equal(connectionsCountLabel(sim), 'Direto · ida e volta');
});

test('multicity keeps independent hops and one route summary', () => {
    const sim = applyFlightTripKind(
        {
            origin: 'Recife (REC)',
            destination: 'Madri (MAD)',
            departsAt: '2026-05-01T10:00'
        },
        'multicity'
    );
    const withLisbon = normalizeFlightSimulation({
        ...sim,
        hops: [
            sim.hops[0],
            {
                ...sim.hops[1],
                origin: 'Lisboa (LIS)',
                destination: 'Recife (REC)',
                departsAt: '2026-05-12T09:00'
            }
        ]
    });
    assert.equal(withLisbon.tripKind, 'multicity');
    assert.equal(withLisbon.isRoundTrip, false);
    assert.equal(withLisbon.hops[1].origin, 'Lisboa (LIS)');
    assert.match(simulationRouteSummary(withLisbon), /Recife/);
    assert.match(simulationRouteSummary(withLisbon), /Lisboa/);
    assert.match(
        simulationRouteSummary(
            normalizeFlightSimulation({
                tripKind: 'multicity',
                hops: [
                    { origin: 'Pequim (PEK)', destination: 'Praga' },
                    { origin: 'Praga', destination: 'Madri (MAD)' }
                ]
            })
        ),
        /Praga \(PRG\)/
    );
    assert.equal(connectionsCountLabel(withLisbon), 'Direto · multidestino');
});

test('switching kinds preserves first hop and can add a third city', () => {
    const round = applyFlightTripKind(
        normalizeFlightSimulation({
            origin: 'Recife (REC)',
            destination: 'Madri (MAD)',
            isRoundTrip: true
        }),
        'multicity'
    );
    assert.equal(round.hops.length, 2);
    const three = addFlightHop(round);
    assert.equal(three.hops.length, 3);
    const one = applyFlightTripKind(three, 'oneway');
    assert.equal(one.tripKind, 'oneway');
    assert.equal(one.hops.length, 1);
    assert.equal(one.destination, 'Madri (MAD)');
});

test('duplicate copies hops with new ids', () => {
    const sim = applyFlightTripKind(
        { origin: 'Recife (REC)', destination: 'Madri (MAD)' },
        'multicity'
    );
    const copy = duplicateFlightSimulation(sim);
    assert.notEqual(copy.id, sim.id);
    assert.notEqual(copy.hops[0].id, sim.hops[0].id);
    assert.equal(copy.tripKind, 'multicity');
});

test('google flights url for multicity lists each hop', () => {
    const url = googleFlightsSearchURLFromSim({
        tripKind: 'multicity',
        hops: [
            { origin: 'Recife (REC)', destination: 'Madri (MAD)', departsAt: '2026-05-01T10:00' },
            { origin: 'Lisboa (LIS)', destination: 'Recife (REC)', departsAt: '2026-05-12T09:00' }
        ]
    });
    assert.ok(url.includes('google.com/travel/flights'));
    assert.ok(decodeURIComponent(url).includes('REC'));
    assert.ok(decodeURIComponent(url).includes('LIS'));
});
