import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    invalidatePresentationReadCache,
    presentationReadCacheGeneration,
    presentationReadCacheKey,
    readPresentationReadCache,
    writePresentationReadCache
} from '../../../front/src/frentes/presentation/presentationReadCacheCore.ts';

describe('presentation read cache', () => {
    it('isolates entries per user and competence', () => {
        invalidatePresentationReadCache();
        const gen = presentationReadCacheGeneration();
        const key = presentationReadCacheKey({ period: 'month-12', civilYear: 2026 });
        writePresentationReadCache('u1', key, { presentation: { meta: { version: 2 } } }, gen);
        assert.equal(readPresentationReadCache('u1', key)?.body?.presentation?.meta?.version, 2);
        assert.equal(readPresentationReadCache('u2', key), null);
    });

    it('drops stale writes after invalidation', () => {
        invalidatePresentationReadCache();
        const gen = presentationReadCacheGeneration();
        const key = presentationReadCacheKey({ period: 'month-11', civilYear: 2026 });
        invalidatePresentationReadCache('u1');
        writePresentationReadCache('u1', key, { presentation: { meta: { version: 2 } } }, gen);
        assert.equal(readPresentationReadCache('u1', key), null);
    });
});