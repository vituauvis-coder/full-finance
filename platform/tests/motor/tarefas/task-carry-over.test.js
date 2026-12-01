import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    taskCarryOverActive,
    taskCarryOverDbPatch,
    taskCarryOverOnComplete,
    taskAgendaDayKeysForCarry,
    taskEffectiveSpan
} from '../../../../motor/tarefas/task-carry-over.js';

const task = (overrides) => ({
    status: 'a_fazer',
    startDate: null,
    dueDate: null,
    ...overrides
});

describe('taskCarryOverActive', () => {
    it('detects recent overdue', () => {
        assert.equal(taskCarryOverActive(task({ dueDate: '2025-11-28' }), '2025-12-01'), true);
    });

    it('ignores ancient backlog', () => {
        assert.equal(taskCarryOverActive(task({ dueDate: '2024-01-01' }), '2025-12-01'), false);
    });

    it('ignores google imports', () => {
        assert.equal(
            taskCarryOverActive(task({ dueDate: '2025-11-28', taskSource: 'google_calendar' }), '2025-12-01'),
            false
        );
    });
});

describe('taskAgendaDayKeysForCarry', () => {
    it('single-day overdue → due day and today only', () => {
        assert.deepEqual(taskAgendaDayKeysForCarry(task({ dueDate: '2025-11-28' }), '2025-12-01'), [
            '2025-11-28',
            '2025-12-01'
        ]);
    });
});

describe('taskEffectiveSpan', () => {
    it('carry span for single day is due → today', () => {
        assert.deepEqual(taskEffectiveSpan(task({ dueDate: '2025-11-28' }), '2025-12-01'), {
            lo: '2025-11-28',
            hi: '2025-12-01'
        });
    });
});

describe('taskCarryOverDbPatch', () => {
    it('disabled (no mass DB updates)', () => {
        assert.equal(taskCarryOverDbPatch(task({ dueDate: '2025-11-28' }), '2025-12-01'), null);
    });
});

describe('taskCarryOverOnComplete', () => {
    it('freezes span when completing late', () => {
        assert.deepEqual(
            taskCarryOverOnComplete(task({ dueDate: '2025-11-28' }), '2025-12-01'),
            { startDate: '2025-11-28', dueDate: '2025-12-01' }
        );
    });
});