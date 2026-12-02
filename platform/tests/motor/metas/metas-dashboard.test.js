import test from 'node:test';
import assert from 'node:assert/strict';
import {
    filterMetasByYear,
    metasKpiCounts,
    metasByQuadrant,
    normalizeMetaGoal
} from '../../../../motor/metas/metas-dashboard.js';

test('filterMetasByYear filtra pelo ano civil', () => {
    const goals = [
        normalizeMetaGoal({ name: 'A', goalYear: 2026, lifeCategory: 'pessoal', quadrant: 'important', status: 'em_andamento' }),
        normalizeMetaGoal({ name: 'B', goalYear: 2025, lifeCategory: 'pessoal', quadrant: 'later', status: 'planejada' })
    ];
    assert.equal(filterMetasByYear(goals, 2026).length, 1);
});

test('metasByQuadrant agrupa e filtra categoria', () => {
    const goals = [
        { name: 'X', goalYear: 2026, lifeCategory: 'saude', quadrant: 'urgent_important', progressPercent: 40, status: 'em_andamento' },
        { name: 'Y', goalYear: 2026, lifeCategory: 'trabalho', quadrant: 'urgent_important', progressPercent: 10, status: 'em_andamento' }
    ].map((g) => normalizeMetaGoal(g));
    const all = metasByQuadrant(goals, 'todas');
    assert.equal(all.urgent_important.length, 2);
    const saude = metasByQuadrant(goals, 'saude');
    assert.equal(saude.urgent_important.length, 1);
});

test('metasKpiCounts resume status', () => {
    const goals = [
        normalizeMetaGoal({ name: '1', status: 'concluida', goalYear: 2026, lifeCategory: 'pessoal', quadrant: 'later' }),
        normalizeMetaGoal({ name: '2', status: 'em_andamento', goalYear: 2026, lifeCategory: 'pessoal', quadrant: 'important' })
    ];
    const k = metasKpiCounts(goals);
    assert.equal(k.total, 2);
    assert.equal(k.concluida, 1);
    assert.equal(k.em_andamento, 1);
});