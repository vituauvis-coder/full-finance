import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    layoverHoursFieldValue,
    layoverMinutesFromHoursField
} from '../../../front/src/frentes/viagens/domain/flightDisplay.ts';

test('layoverHoursFieldValue converts minutes to hours', () => {
    assert.equal(layoverHoursFieldValue(null), '');
    assert.equal(layoverHoursFieldValue(120), '2');
    assert.equal(layoverHoursFieldValue(90), '1.5');
});

test('layoverMinutesFromHoursField converts hours to minutes', () => {
    assert.equal(layoverMinutesFromHoursField(''), null);
    assert.equal(layoverMinutesFromHoursField('2'), 120);
    assert.equal(layoverMinutesFromHoursField('1,5'), 90);
});