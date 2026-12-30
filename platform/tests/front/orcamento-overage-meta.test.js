import assert from 'node:assert/strict';
import test from 'node:test';

import {
    accumulationBudgetFromCaps,
    buildOrcamentoSnapshot,
    sumAccumulationBudget,
    sumBudgetCaps
} from '../../../front/src/frentes/viagens/components/orcamento/orcamento-model.ts';

test('meta da categoria usa o maior entre teto e comprometido', () => {
    assert.equal(
        accumulationBudgetFromCaps([
            { cap: 12000, used: 14061.24 },
            { cap: 6000, used: 2100 },
            { cap: 0, used: 800 }
        ]),
        20061.24
    );
});

test('teto permanece o plano e a meta sobe com o excedente', () => {
    const draft = {
        title: 'China',
        startsOn: '2027-04-17',
        endsOn: '2027-05-15',
        statusOverride: '',
        budgetCaps: {
            extras: 2000,
            custom_voos: 12000
        },
        payload: {
            budgetHiddenCategories: ['voos'],
            budgetCustomCategories: [{ id: 'custom_voos', label: 'Voos' }],
            expenses: [
                {
                    id: 'passagens',
                    amount: 14061.24,
                    category: 'extras',
                    customCategoryId: 'custom_voos',
                    description: 'Passagens',
                    spentOn: '2026-12-01',
                    paidFromCofrinho: true
                }
            ]
        }
    };

    assert.equal(sumBudgetCaps(draft), 14000);
    assert.equal(sumAccumulationBudget(draft), 16061.24);

    const snap = buildOrcamentoSnapshot(draft, new Date('2026-12-27T12:00:00-03:00'));
    const voos = snap.categoryRows.find((row) => row.id === 'custom_voos');
    assert.equal(snap.totalCaps, 14000);
    assert.equal(voos?.cap, 12000);
    assert.equal(voos?.used, 14061.24);
    assert.ok((voos?.pct ?? 0) > 100);
    assert.equal(snap.accumulation.meta, 16061.24);
    assert.equal(snap.accumulation.faltaJuntar, 16061.24);
});
