import test from 'node:test';
import assert from 'node:assert/strict';
import {
    goalProgressPercent,
    goalRemainingAmount,
    goalSavedAmount
} from '../../../../motor/metas/goal-progress.js';
import { normalizeGoalTypeKey } from '../../../../motor/metas/goal-types.js';

test('goalSavedAmount ignora negativos', () => {
    assert.equal(goalSavedAmount(-10), 0);
    assert.equal(goalSavedAmount(150), 150);
});

test('goalProgressPercent limita em 100%', () => {
    assert.equal(goalProgressPercent(50, 100), 50);
    assert.equal(goalProgressPercent(200, 100), 100);
    assert.equal(goalProgressPercent(10, 0), 0);
});

test('goalRemainingAmount não fica negativo', () => {
    assert.equal(goalRemainingAmount(40, 100), 60);
    assert.equal(goalRemainingAmount(120, 100), 0);
});

test('normalizeGoalTypeKey cai em outro', () => {
    assert.equal(normalizeGoalTypeKey('viagem'), 'viagem');
    assert.equal(normalizeGoalTypeKey('invalid'), 'outro');
});