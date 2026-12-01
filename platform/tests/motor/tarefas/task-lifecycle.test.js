import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTaskStatus, taskStatusLabel } from '../../../../motor/tarefas/task-lifecycle.js';

describe('normalizeTaskStatus', () => {
    it('defaults to a_fazer', () => {
        assert.equal(normalizeTaskStatus(''), 'a_fazer');
        assert.equal(normalizeTaskStatus(undefined), 'a_fazer');
    });

    it('accepts known statuses', () => {
        assert.equal(normalizeTaskStatus('agora'), 'agora');
        assert.equal(normalizeTaskStatus('feita'), 'feita');
    });

    it('rejects unknown', () => {
        assert.equal(normalizeTaskStatus('invalid'), 'a_fazer');
    });
});

describe('taskStatusLabel', () => {
    it('returns Portuguese label', () => {
        assert.equal(taskStatusLabel('feita'), 'Feita');
    });
});