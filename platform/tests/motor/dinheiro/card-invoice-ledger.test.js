import assert from 'node:assert/strict';
import test from 'node:test';
import { listCardInvoiceBucketsForCivilMonth } from '../../../../motor/dinheiro/card-invoice-ledger.js';
import { buildInvoicesByDueDay } from '../../../../motor/dinheiro/cash-heatmap.js';

test('fatura extrato: total do cartão = soma das parcelas do mês (paridade Saídas)', () => {
    const accounts = [{ id: 'pj', name: 'Inter PJ', type: 'cartao_credito', dueDay: 7, closeDay: 1 }];
    const expenses = [
        { id: 'a', amount: 1200, installmentCount: 12, date: '2026-08-10', accountId: 'pj' },
        { id: 'b', amount: 600, installmentCount: 6, date: '2026-10-05', accountId: 'pj' }
    ];
    const buckets = listCardInvoiceBucketsForCivilMonth(accounts, expenses, 2026, 11);
    const map = buildInvoicesByDueDay(accounts, expenses, 2026, 11);
    const day7 = (map.get(7) ?? []).find((r) => String(r.cardId) === 'pj');
    const card = buckets.find((b) => String(b.cardId) === 'pj');
    assert.ok(card, 'bucket do cartão');
    assert.ok(day7, 'mapa dia 7');
    assert.equal(day7.amount, card.amount);
    assert.equal(card.amount, 100 + 100);
});

test('fatura extrato: cobrança no dia 26 não tira a fatura do vencimento', () => {
    const accounts = [{ id: 'inter', name: 'Inter', type: 'cartao_credito', dueDay: 7, closeDay: 1 }];
    const expenses = [
        {
            id: 'skin',
            amount: 237.19,
            installmentCount: 3,
            date: '2026-11-20',
            accountId: 'inter',
            description: 'Skin care'
        },
        {
            id: 'nov',
            description: 'Melimais',
            category: 'Assinaturas',
            amount: 10,
            installmentCount: 1,
            recurrenceGroupId: 'melimais',
            date: '2026-11-26T15:00:00.000Z',
            accountId: 'inter'
        },
        {
            id: 'dez',
            description: 'Melimais',
            category: 'Assinaturas',
            amount: 10,
            installmentCount: 1,
            recurrenceGroupId: 'melimais',
            date: '2026-12-26T15:00:00.000Z',
            accountId: 'inter'
        }
    ];
    const map = buildInvoicesByDueDay(accounts, expenses, 2026, 11);
    const onDue = (map.get(7) ?? []).find((r) => String(r.cardId) === 'inter');
    assert.ok(onDue, 'fatura no dia 7');
    assert.equal(map.get(26), undefined);
});