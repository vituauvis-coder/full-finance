import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapFluxReadBalanceEndToChartSeries } from '../../../front/src/frentes/dashboard/domain/mapFluxReadBalanceEnd.ts';
import {
    assertFluxReadBalanceYearResponse,
    parseFluxReadBalanceYearSeries
} from '../../../front/src/frentes/dashboard/domain/validateFluxReadBalanceResponse.ts';
import {
    invalidateFluxBalanceSeriesCache,
    peekFluxBalanceSeriesCache,
    fluxBalanceCacheGeneration,
    subscribeFluxBalanceSeriesCache,
    writeFluxBalanceSeriesCache,
    readFluxBalanceSeriesCache
} from '../../../front/src/frentes/dashboard/domain/fluxBalanceSeriesCacheCore.ts';

function validBody(year) {
    return {
        presentation: {
            meta: {
                version: 1,
                scope: 'year',
                civilYear: year,
                includeBalanceSeries: true,
                semantics: 'fluxChart'
            },
            series: {
                balanceEnd: Array.from({ length: 12 }, (_, i) => ({
                    amount: `${(i + 1) * 100}.00`,
                    dataAvailable: true,
                    semantics: 'cashSaldoEndOfPeriod'
                }))
            }
        }
    };
}

test('mapFluxReadBalanceEndToChartSeries — sem zero fictício', () => {
    const mapped = mapFluxReadBalanceEndToChartSeries([
        { amount: '1234.50', dataAvailable: true, semantics: 'cashSaldoEndOfPeriod' },
        { amount: null, dataAvailable: false, semantics: 'cashSaldoEndOfPeriod' },
        { amount: '0.00', dataAvailable: true, semantics: 'cashSaldoEndOfPeriod' }
    ]);
    assert.deepEqual(mapped, [1234.5, null, 0]);
});

test('validateFluxReadBalanceYearResponse — contrato 12 posições e competência', () => {
    const cells = assertFluxReadBalanceYearResponse(validBody(2026), 2026);
    assert.equal(cells.length, 12);
    const series = parseFluxReadBalanceYearSeries(validBody(2027), 2027);
    assert.equal(series.length, 12);
    assert.equal(series[0], 100);
});

test('validateFluxReadBalanceYearResponse — erros explícitos', () => {
    assert.throws(() => assertFluxReadBalanceYearResponse({}, 2026), /presentation ausente/);
    assert.throws(
        () =>
            assertFluxReadBalanceYearResponse(
                {
                    presentation: {
                        meta: { version: 1, scope: 'year', civilYear: 2026, includeBalanceSeries: true },
                        series: { balanceEnd: [{ amount: '1', dataAvailable: true }] }
                    }
                },
                2026
            ),
        /12 posições/
    );
    assert.throws(
        () => assertFluxReadBalanceYearResponse(validBody(2026), 2027),
        /civilYear não confere/
    );
    assert.throws(
        () =>
            assertFluxReadBalanceYearResponse(
                {
                    presentation: {
                        meta: {
                            version: 1,
                            scope: 'year',
                            civilYear: 2026,
                            includeBalanceSeries: false
                        },
                        series: { balanceEnd: Array(12).fill({ amount: '0', dataAvailable: true }) }
                    }
                },
                2026
            ),
        /includeBalanceSeries/
    );
});

test('flux balance cache — geração bloqueia repovoamento após invalidação', () => {
    const gen0 = fluxBalanceCacheGeneration();
    assert.equal(writeFluxBalanceSeriesCache('user-a', 2026, [1, 2], gen0), true);
    invalidateFluxBalanceSeriesCache();
    assert.equal(writeFluxBalanceSeriesCache('user-a', 2026, [9, 9], gen0), false);
    assert.equal(peekFluxBalanceSeriesCache('user-a', 2026), null);

    const gen1 = fluxBalanceCacheGeneration();
    assert.equal(writeFluxBalanceSeriesCache('user-a', 2026, [3, 4], gen1), true);
    assert.deepEqual(peekFluxBalanceSeriesCache('user-a', 2026), [3, 4]);
});

test('flux balance cache — isolamento usuário e ano', () => {
    invalidateFluxBalanceSeriesCache();
    const g = fluxBalanceCacheGeneration();
    writeFluxBalanceSeriesCache('user-a', 2026, [1], g);
    writeFluxBalanceSeriesCache('user-b', 2026, [2], g);
    writeFluxBalanceSeriesCache('user-a', 2027, [3], g);
    assert.deepEqual(peekFluxBalanceSeriesCache('user-a', 2026), [1]);
    assert.deepEqual(peekFluxBalanceSeriesCache('user-b', 2026), [2]);
    assert.deepEqual(peekFluxBalanceSeriesCache('user-a', 2027), [3]);
    assert.equal(peekFluxBalanceSeriesCache('user-c', 2026), null);
});

test('flux balance cache — leitura descarta entrada de geração antiga', () => {
    invalidateFluxBalanceSeriesCache();
    const g = fluxBalanceCacheGeneration();
    writeFluxBalanceSeriesCache('u', 2026, [5], g);
    invalidateFluxBalanceSeriesCache();
    assert.equal(readFluxBalanceSeriesCache('u', 2026), null);
});

test('subscribe + invalidação incrementa geração', () => {
    const before = fluxBalanceCacheGeneration();
    invalidateFluxBalanceSeriesCache();
    assert.equal(fluxBalanceCacheGeneration(), before + 1);
    const gens = [];
    const unsub = subscribeFluxBalanceSeriesCache(() => gens.push(fluxBalanceCacheGeneration()));
    invalidateFluxBalanceSeriesCache('user-a');
    unsub();
    assert.ok(gens.length >= 1);
});