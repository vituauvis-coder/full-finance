import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    pickPresentationReadForContext,
    presentationReadContextKey
} from '../../../front/src/frentes/presentation/presentationReadContext.ts';

describe('presentation read context', () => {
    it('builds stable keys per uid and competence', () => {
        assert.equal(presentationReadContextKey(true, 'u1', 'month-10', 2026), 'u1|month-10|2026');
        assert.equal(presentationReadContextKey(false, 'u1', 'month-10', 2026), '');
    });

    it('hides bound data when active context changed (pre-paint safe)', () => {
        const stale = {
            contextKey: 'u1|month-10|2026',
            loading: false,
            error: null,
            presentation: { meta: { version: 2 } }
        };
        const out = pickPresentationReadForContext(stale, 'u2|month-10|2026');
        assert.equal(out.presentation, null);
        assert.equal(out.loading, true);
        assert.equal(out.error, null);
    });
});