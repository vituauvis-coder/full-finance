import assert from 'node:assert/strict';
import test from 'node:test';

import {
    applyCofrinhoAporteSourceDescriptions,
    collectCofrinhoInflowEvents,
    cofrinhoAporteDisplayDescription
} from '../../../front/src/frentes/dinheiro/domain/cofrinhoInflowEvents.ts';
import { buildCofrinhoSaidasExtratoMovements } from '../../../front/src/frentes/dinheiro/domain/cofrinhoSaidasExtrato.ts';

const buckets = [{ id: 'china', name: 'Fundo China' }];
const accounts = [{ id: 'itau', name: 'Itaú', type: 'conta_corrente' }];

const source = {
    id: 'pool-1',
    amount: 0,
    description: 'Iphone 14',
    category: 'Cofrinhos',
    subcategory: 'Pool',
    date: '2026-12-30',
    accountId: 'itau',
    isPaid: true,
    isCofrinho: true
};

const allocated = {
    id: 'alloc-1',
    amount: 700,
    description: 'Aporte — Fundo China',
    category: 'Cofrinhos',
    subcategory: 'Fundo China',
    date: '2026-12-30',
    accountId: 'itau',
    isPaid: true,
    isCofrinho: true
};

const application = {
    id: 'app-1',
    bucketId: 'china',
    referenceMonth: '2026-12-01',
    amount: 700,
    accountId: 'itau',
    createdAt: '2026-12-30T18:54:27.554Z',
    sourceExpenseId: 'pool-1',
    allocatedExpenseId: 'alloc-1'
};

test('aporte mostra a descrição anotada na saída original', () => {
    assert.equal(cofrinhoAporteDisplayDescription(application, [source, allocated]), 'Iphone 14');

    const events = collectCofrinhoInflowEvents(buckets, [application], [source, allocated]);
    assert.equal(events.length, 1);
    assert.equal(events[0].title, 'Iphone 14');
});

test('descrição editada no aporte continua valendo', () => {
    const edited = { ...allocated, description: 'Celular da viagem' };
    assert.equal(cofrinhoAporteDisplayDescription(application, [source, edited]), 'Celular da viagem');
});

test('extrato de saídas do cofrinho usa a descrição original', () => {
    const rows = buildCofrinhoSaidasExtratoMovements({
        allExpenses: [source, allocated],
        filtered: [allocated],
        accounts,
        buckets,
        applications: [application],
        monthlyBalances: [],
        tripPayloadOutflows: [],
        period: 'dezembro',
        civilYear: 2026
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].description, 'Iphone 14');
    assert.equal(rows[0].amount, 700);
});

test('carga dos movimentos troca o texto genérico do aporte pela nota original', () => {
    const next = applyCofrinhoAporteSourceDescriptions([source, allocated], [application]);
    assert.equal(next.find((row) => row.id === 'alloc-1')?.description, 'Iphone 14');
    assert.equal(next.find((row) => row.id === 'pool-1')?.description, 'Iphone 14');
});
