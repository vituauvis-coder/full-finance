import test from 'node:test';
import assert from 'node:assert/strict';
import {
    groupExpensesByRecurrenceGroupId,
    recurrenceGroupIdsNeedingScheduleRepair,
    recurrenceGroupIdsNeedingCardSubscriptionConsolidation
} from '../../../../motor/dinheiro/recurrence-group-maintenance-scan.js';

const G = 'grp-1';
const CARD = { id: 'card-1', type: 'cartao_credito' };
const CASH = { id: 'cash-1', type: 'conta_corrente' };

test('groupExpensesByRecurrenceGroupId ignora linhas sem grupo', () => {
    const rows = [
        { id: 'a', recurrenceGroupId: G },
        { id: 'b', recurrenceGroupId: G },
        { id: 'c', recurrenceGroupId: null }
    ];
    const map = groupExpensesByRecurrenceGroupId(rows);
    assert.equal(map.size, 1);
    assert.equal(map.get(G)?.length, 2);
});

test('schedule repair: série saudável não entra no set', () => {
    const mk = (m) => ({
        id: `e-${m}`,
        recurrenceGroupId: G,
        accountId: CARD.id,
        date: `2026-${String(m).padStart(2, '0')}-02`,
        amount: 50
    });
    const groups = groupExpensesByRecurrenceGroupId([mk(1), mk(2), mk(3)]);
    const need = recurrenceGroupIdsNeedingScheduleRepair(groups);
    assert.equal(need.size, 0);
});

test('schedule repair: fantasma em outro ano entra no set', () => {
    const peers = [
        {
            id: 'e1',
            recurrenceGroupId: G,
            accountId: CARD.id,
            date: '2026-01-02',
            amount: 50
        },
        {
            id: 'e2',
            recurrenceGroupId: G,
            accountId: CARD.id,
            date: '2025-06-02',
            amount: 50
        }
    ];
    const groups = groupExpensesByRecurrenceGroupId(peers);
    const need = recurrenceGroupIdsNeedingScheduleRepair(groups);
    assert.equal(need.has(G), true);
});

test('card consolidation: assinatura em cartão, sem reparo de agenda', () => {
    const peers = [
        {
            id: 'e1',
            recurrenceGroupId: G,
            accountId: CARD.id,
            category: 'Assinaturas',
            installmentCount: 1,
            date: '2026-01-10',
            amount: 30
        },
        {
            id: 'e2',
            recurrenceGroupId: G,
            accountId: CARD.id,
            category: 'Assinaturas',
            installmentCount: 1,
            date: '2026-02-10',
            amount: 30
        }
    ];
    const groups = groupExpensesByRecurrenceGroupId(peers);
    const accountById = new Map([[CARD.id, CARD]]);
    const schedule = recurrenceGroupIdsNeedingScheduleRepair(groups);
    assert.equal(schedule.size, 0);
    const consolidate = recurrenceGroupIdsNeedingCardSubscriptionConsolidation(groups, accountById);
    assert.equal(consolidate.has(G), true);
});

test('card consolidation: conta caixa não entra', () => {
    const peers = [
        {
            id: 'e1',
            recurrenceGroupId: G,
            accountId: CASH.id,
            recurringMonthly: true,
            installmentCount: 1,
            date: '2026-01-10',
            amount: 30
        },
        {
            id: 'e2',
            recurrenceGroupId: G,
            accountId: CASH.id,
            recurringMonthly: true,
            installmentCount: 1,
            date: '2026-02-10',
            amount: 30
        }
    ];
    const groups = groupExpensesByRecurrenceGroupId(peers);
    const consolidate = recurrenceGroupIdsNeedingCardSubscriptionConsolidation(groups, new Map([[CASH.id, CASH]]));
    assert.equal(consolidate.size, 0);
});