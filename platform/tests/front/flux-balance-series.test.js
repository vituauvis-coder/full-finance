import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapFluxReadBalanceEndToChartSeries } from '../../../front/src/frentes/dashboard/domain/mapFluxReadBalanceEnd.ts';
import {
    invalidateFluxBalanceSeriesCache,
    peekFluxBalanceSeriesCache,
    fluxBalanceCacheGeneration,
    subscribeFluxBalanceSeriesCache,
    writeFluxBalanceSeriesCache
} from '../../../front/src/frentes/dashboard/domain/fluxBalanceSeriesCacheCore.ts';

test('mapFluxReadBalanceEndToChartSeries — sem zero fictício', () => {
    const mapped = mapFluxReadBalanceEndToChartSeries([
        { amount: '1234.50', dataAvailable: true, semantics: 'cashSaldoEndOfPeriod' },
        { amount: null, dataAvailable: false, semantics: 'cashSaldoEndOfPeriod' },
        { amount: '0.00', dataAvailable: true, semantics: 'cashSaldoEndOfPeriod' }
    ]);
    assert.deepEqual(mapped, [1234.5, null, 0]);
});

test('flux balance cache — por usuário/ano e invalidação', () => {
    const before = fluxBalanceCacheGeneration();
    invalidateFluxBalanceSeriesCache();
    assert.equal(fluxBalanceCacheGeneration(), before + 1);

    const gens = [];
    const unsub = subscribeFluxBalanceSeriesCache(() => gens.push(fluxBalanceCacheGeneration()));
    invalidateFluxBalanceSeriesCache('user-a');
    unsub();
    assert.ok(gens.length >= 1);
    assert.equal(peekFluxBalanceSeriesCache('user-a', 2026), null);

    writeFluxBalanceSeriesCache('user-b', 2027, [1, 2, null]);
    assert.deepEqual(peekFluxBalanceSeriesCache('user-b', 2027), [1, 2, null]);
    invalidateFluxBalanceSeriesCache('user-b');
    assert.equal(peekFluxBalanceSeriesCache('user-b', 2027), null);
});