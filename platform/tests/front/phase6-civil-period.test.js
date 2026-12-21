import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    resolvePresentationThroughDay,
    webPeriodToPresentationApiQuery
} from '../../../front/src/frentes/presentation/presentationCivilPeriod.ts';

describe('web ↔ API civil period boundary', () => {
    for (let monthIndex = 0; monthIndex < 12; monthIndex += 1) {
        it(`month-${monthIndex} in 2026 maps to API month-${monthIndex + 1}`, () => {
            const webPeriod = `month-${monthIndex}`;
            const q = webPeriodToPresentationApiQuery(webPeriod, 2026);
            assert.ok(q);
            assert.equal(q.webPeriod, webPeriod);
            assert.equal(q.monthIndex, monthIndex);
            assert.equal(q.civilMonth, monthIndex + 1);
            assert.equal(q.apiPeriod, `month-${monthIndex + 1}`);
        });
    }

    it('year turn: web month-11 (dez) vs month-0 (jan) next year', () => {
        const dec = webPeriodToPresentationApiQuery('month-11', 2026);
        const jan = webPeriodToPresentationApiQuery('month-0', 2027);
        assert.equal(dec.apiPeriod, 'month-12');
        assert.equal(jan.apiPeriod, 'month-1');
        assert.equal(jan.civilYear, 2027);
    });

    it('throughDay only for current civil month', () => {
        const now = new Date(2026, 10, 18, 15, 0, 0, 0); // Nov/2026
        assert.equal(resolvePresentationThroughDay('month-10', 2026, now), 18);
        assert.equal(resolvePresentationThroughDay('month-11', 2026, now), undefined);
        assert.equal(resolvePresentationThroughDay('month-9', 2026, now), undefined);
    });
});