import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    CanonicalMoneyParseError,
    parseCanonicalMoneyString,
    tryParseCanonicalMoneyString
} from '../../../front/src/frentes/presentation/parseCanonicalMoney.ts';

describe('parseCanonicalMoneyString', () => {
    it('parses toFixed(2) decimals without scaling', () => {
        assert.equal(parseCanonicalMoneyString('10.50'), 10.5);
        assert.equal(parseCanonicalMoneyString('0.01'), 0.01);
        assert.equal(parseCanonicalMoneyString('100.00'), 100);
        assert.equal(parseCanonicalMoneyString('1234.56'), 1234.56);
    });

    it('preserves negatives', () => {
        assert.equal(parseCanonicalMoneyString('-3.25'), -3.25);
        assert.equal(parseCanonicalMoneyString('-100'), -100);
    });

    it('does not treat dot as thousands separator', () => {
        assert.throws(() => parseCanonicalMoneyString('1.234.56'), CanonicalMoneyParseError);
    });

    it('rejects invalid values (tryParse returns null)', () => {
        assert.throws(() => parseCanonicalMoneyString(''), CanonicalMoneyParseError);
        assert.throws(() => parseCanonicalMoneyString('abc'), CanonicalMoneyParseError);
        assert.equal(tryParseCanonicalMoneyString('nope'), null);
    });
});