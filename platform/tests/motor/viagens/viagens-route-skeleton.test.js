import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    isTransporteTabRouteChange,
    isViagensSoftRouteChange
} from '../../../../motor/viagens/viagens-route-skeleton.js';

test('transporte tab swap is soft', () => {
    assert.equal(
        isTransporteTabRouteChange('/viagens/abc/transporte/voos', '/viagens/abc/transporte/terrestre'),
        true
    );
});

test('same trip modules are soft navigations', () => {
    assert.equal(
        isViagensSoftRouteChange('/viagens/trip-1', '/viagens/trip-1/hospedagens'),
        true
    );
    assert.equal(isViagensSoftRouteChange('/viagens/trip-1', '/viagens/trip-1/roteiros'), true);
});

test('different trips or atlas entry are not soft', () => {
    assert.equal(isViagensSoftRouteChange('/viagens', '/viagens/trip-1'), false);
    assert.equal(isViagensSoftRouteChange('/viagens/trip-1', '/viagens/trip-2'), false);
});