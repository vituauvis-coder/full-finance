import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildFinanceExpenseDraft,
    buildTripExpenseFromFinance,
    FINANCE_TRIP_CATEGORY,
    financeTripSubcategory,
    tripExpenseSubcategory
} from '../../../../motor/viagens/trip-finance-fields.js';

test('financeTripSubcategory usa o nome da viagem', () => {
    assert.equal(financeTripSubcategory('China 2026'), 'China 2026');
    assert.equal(financeTripSubcategory('  '), 'Viagem');
    assert.equal(financeTripSubcategory(null), 'Viagem');
});

test('buildFinanceExpenseDraft exige conta e valor no Pix', () => {
    assert.equal(
        buildFinanceExpenseDraft({ id: 'e1', amount: 100, paymentMethod: 'pix' }, 'trip-1'),
        null
    );
    assert.equal(
        buildFinanceExpenseDraft(
            { id: 'e1', amount: 0, paymentMethod: 'pix', accountId: 'bank-1' },
            'trip-1'
        ),
        null
    );
});

test('buildFinanceExpenseDraft espelha Pix com categoria Viagens e subcategoria = nome da viagem', () => {
    const draft = buildFinanceExpenseDraft(
        {
            id: 'e-pass',
            amount: 257.77,
            paymentMethod: 'pix',
            accountId: 'bank-1',
            category: 'documentos',
            description: 'Passaporte',
            spentOn: '2026-11-10',
            paidFromCofrinho: false
        },
        'trip-abc',
        { tripTitle: 'China 2026' }
    );
    assert.ok(draft);
    assert.equal(draft.category, FINANCE_TRIP_CATEGORY);
    assert.equal(draft.subcategory, 'China 2026');
    assert.equal(draft.description, 'Passaporte');
    assert.equal(draft.amount, 257.77);
    assert.equal(draft.installmentCount, 1);
    assert.equal(draft.isPaid, true);
    assert.equal(draft.isCofrinho, false);
    assert.equal(draft.accountId, 'bank-1');
    assert.equal(draft.tripExpenseId, 'e-pass');
});

test('buildFinanceExpenseDraft Pix do cofrinho da viagem espelha tipo C', () => {
    const draft = buildFinanceExpenseDraft(
        {
            id: 'e2',
            amount: 50,
            paymentMethod: 'pix',
            accountId: 'bank-1',
            paidFromCofrinho: true,
            spentOn: '2026-11-01'
        },
        'trip-1',
        { tripTitle: 'Chile' }
    );
    assert.ok(draft);
    assert.equal(draft.category, FINANCE_TRIP_CATEGORY);
    assert.equal(draft.subcategory, 'Chile');
    assert.equal(draft.paidFromCofrinho, true);
    assert.equal(draft.isPaid, true);
});

test('buildFinanceExpenseDraft exige conta e valor no cartão', () => {
    assert.equal(
        buildFinanceExpenseDraft(
            { id: 'e1', amount: 0, paymentMethod: 'credit_card', accountId: 'acc' },
            'trip-1'
        ),
        null
    );
    assert.equal(
        buildFinanceExpenseDraft(
            { id: 'e1', amount: 50, paymentMethod: 'credit_card' },
            'trip-1'
        ),
        null
    );
});

test('confirmar origem cofrinho no payload não altera o draft financeiro do cartão', () => {
    const before = buildFinanceExpenseDraft(
        {
            id: 'e-origem',
            amount: 900,
            paymentMethod: 'credit_card',
            accountId: 'card-1',
            installments: 3,
            description: 'Hotel teste',
            spentOn: '2026-12-07',
            paidFromCofrinho: false
        },
        'trip-1',
        { tripTitle: 'Viagem teste' }
    );
    const after = buildFinanceExpenseDraft(
        {
            id: 'e-origem',
            amount: 900,
            paymentMethod: 'credit_card',
            accountId: 'card-1',
            installments: 3,
            description: 'Hotel teste',
            spentOn: '2026-12-07',
            paidFromCofrinho: false,
            fundingSource: 'cofrinho',
            fundingConfirmed: true,
            installmentFunding: { '1': 'cofrinho', '2': 'cofrinho', '3': 'cofrinho' }
        },
        'trip-1',
        { tripTitle: 'Viagem teste' }
    );
    assert.deepEqual(after, before);
    assert.equal(after.paidFromCofrinho, false);
    assert.equal(after.isPaid, false);
    assert.equal(after.tripExpenseId, 'e-origem');
});

test('buildFinanceExpenseDraft cartão ignora paidFromCofrinho (deve espelhar na fatura)', () => {
    const draft = buildFinanceExpenseDraft(
        {
            id: 'e-esfera',
            amount: 3605,
            paymentMethod: 'credit_card',
            accountId: 'card-1',
            paidFromCofrinho: true,
            installments: 12,
            description: 'Pontos Esfera',
            spentOn: '2026-10-01'
        },
        'trip-1',
        { tripTitle: 'Minha viagem' }
    );
    assert.ok(draft);
    assert.equal(draft.paidFromCofrinho, false);
    assert.equal(draft.isPaid, false);
    assert.equal(draft.installmentCount, 12);
});

test('buildFinanceExpenseDraft cartão usa nome da viagem como subcategoria', () => {
    const draft = buildFinanceExpenseDraft(
        {
            id: 'e1',
            amount: 1200,
            paymentMethod: 'credit_card',
            accountId: 'card-1',
            category: 'transporte',
            description: 'Passagem',
            spentOn: '2026-03-10',
            installments: 3
        },
        'trip-abc',
        { tripTitle: 'Europa' }
    );
    assert.ok(draft);
    assert.equal(draft.category, FINANCE_TRIP_CATEGORY);
    assert.equal(draft.subcategory, 'Europa');
    assert.equal(tripExpenseSubcategory({ category: 'transporte' }), 'Transportes');
    assert.equal(draft.amount, 1200);
    assert.equal(draft.installmentCount, 3);
    assert.equal(draft.tripId, 'trip-abc');
    assert.equal(draft.tripExpenseId, 'e1');
    assert.equal(draft.isPaid, false);
});

test('buildTripExpenseFromFinance espelha Pix pago do cofrinho em Extras', () => {
    const line = buildTripExpenseFromFinance(
        {
            id: 'fin-passagens',
            amount: 7668.36,
            description: 'Passagens China',
            date: '2026-12-25',
            accountId: 'mp-1',
            accountType: 'conta_corrente',
            paidFromCofrinho: true,
            installmentCount: 1
        },
        'te-passagens'
    );
    assert.ok(line);
    assert.equal(line.id, 'te-passagens');
    assert.equal(line.amount, 7668.36);
    assert.equal(line.category, 'extras');
    assert.equal(line.description, 'Passagens China');
    assert.equal(line.spentOn, '2026-12-25');
    assert.equal(line.paymentMethod, 'pix');
    assert.equal(line.installments, 1);
    assert.equal(line.accountId, 'mp-1');
    assert.equal(line.financeExpenseId, 'fin-passagens');
    assert.equal(line.paidFromCofrinho, true);
    assert.equal(line.fundingSource, 'cofrinho');
});

test('buildTripExpenseFromFinance cartão usa parcelas e não marca cofrinho como Pix', () => {
    const line = buildTripExpenseFromFinance(
        {
            id: 'fin-card',
            amount: 3605,
            description: 'Pontos Esfera',
            date: new Date('2026-11-18T12:00:00Z'),
            accountId: 'card-1',
            accountType: 'cartao_credito',
            installmentCount: 12,
            paidFromCofrinho: false
        },
        'te-card'
    );
    assert.ok(line);
    assert.equal(line.paymentMethod, 'credit_card');
    assert.equal(line.installments, 12);
    assert.equal(line.paidFromCofrinho, false);
    assert.equal(line.spentOn, '2026-11-18');
});

test('buildTripExpenseFromFinance recusa valor inválido ou id vazio', () => {
    assert.equal(buildTripExpenseFromFinance({ id: 'fin-1', amount: 0 }, 'te-1'), null);
    assert.equal(buildTripExpenseFromFinance({ id: 'fin-1', amount: 10 }, ''), null);
});
