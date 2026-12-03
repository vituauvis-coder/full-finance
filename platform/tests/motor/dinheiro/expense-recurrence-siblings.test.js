import test from 'node:test';
import assert from 'node:assert/strict';
import {
    expenseAllowsRecurrenceEditScope,
    expenseRecurrenceSeriesPeers
} from '../../../../motor/dinheiro/expense-recurrence-siblings.js';

test('despesa fixa 1x mostra escopo de série mesmo sem espelhos carregados', () => {
    const solo = {
        id: 'only',
        description: 'Claro',
        category: 'Assinaturas',
        accountId: 'bank1',
        isFixed: true,
        installmentCount: 1
    };
    assert.equal(expenseAllowsRecurrenceEditScope(solo, []), true);
});

test('escopo de edição sem recurrenceGroupId quando há espelhos mensais', () => {
    const dec = {
        id: 'dec',
        description: 'Divisão — Plano Multi',
        category: 'Assinaturas',
        subcategory: 'Claro',
        accountId: 'bank1',
        isFixed: true,
        installmentCount: 1
    };
    const jan = { ...dec, id: 'jan', date: '2027-01-01' };
    assert.equal(expenseAllowsRecurrenceEditScope(dec, [dec, jan]), true);
    assert.equal(expenseAllowsRecurrenceEditScope({ ...dec, id: 'solo' }, [dec]), true);
    assert.equal(expenseAllowsRecurrenceEditScope({ ...dec, id: 'x', description: 'Outro' }, [dec, jan]), false);
});

test('Pluggy — mesmo Pix repetido não vira série 2×', () => {
    const pix = {
        id: 'a',
        description: 'Pix enviado Fulano',
        category: 'Outros',
        accountId: 'mp',
        installmentCount: null,
        source: 'pluggy',
        externalRef: 'pluggy:tx-1',
        date: '2025-12-01'
    };
    const pix2 = { ...pix, id: 'b', externalRef: 'pluggy:tx-2', date: '2025-12-15' };
    assert.deepEqual(expenseRecurrenceSeriesPeers(pix, [pix, pix2]), []);
    assert.equal(expenseAllowsRecurrenceEditScope(pix, [pix, pix2]), false);
});

test('expenseRecurrenceSeriesPeers ignora contrato com installmentCount ≥ 2', () => {
    const loan = {
        id: 'loan',
        accountId: 'bank1',
        installmentCount: 12,
        description: 'PUC',
        date: '2025-01-01'
    };
    assert.deepEqual(expenseRecurrenceSeriesPeers(loan, [loan, { ...loan, id: 'x' }]), []);
});