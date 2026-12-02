import assert from 'node:assert/strict';
import test from 'node:test';
import {
    buildDayDetailItems,
    buildInvoicesByDueDay,
    buildMonthDayMap,
    buildYearMonthMap
} from '../../../../motor/dinheiro/cash-heatmap.js';

test('buildYearMonthMap soma saídas do mês civil', () => {
    const accounts = [{ id: 'a1', name: 'Conta', type: 'conta_corrente' }];
    const expenses = [
        { id: 'e1', amount: 40, date: '2026-01-05', accountId: 'a1' },
        { id: 'e2', amount: 60, date: '2026-01-20', accountId: 'a1' },
        { id: 'e3', amount: 30, date: '2026-02-10', accountId: 'a1' }
    ];
    const map = buildYearMonthMap(expenses, [], accounts, 2026);
    assert.equal(map.get(0)?.totalSaida, 100);
    assert.equal(map.get(1)?.totalSaida, 30);
});

test('buildMonthDayMap agrega saída no dia civil', () => {
    const year = 2026;
    const monthIndex = 0;
    const expenses = [{ id: 'e1', amount: 100, date: '2026-01-10T15:00:00', accountId: 'a1' }];
    const map = buildMonthDayMap(expenses, [], [{ id: 'a1', name: 'Conta', type: 'conta_corrente' }], year, monthIndex);
    assert.equal(map.get(10)?.totalSaida, 100);
});

test('buildMonthDayMap ignora gasto pago da meta da viagem', () => {
    const year = 2026;
    const monthIndex = 0;
    const expenses = [
        { id: 'e1', amount: 100, date: '2026-01-10T12:00:00', accountId: 'a1' },
        { id: 'e2', amount: 200, date: '2026-01-11T12:00:00', accountId: 'a1', paidFromCofrinho: true, category: 'Viagens' }
    ];
    const map = buildMonthDayMap(expenses, [], [{ id: 'a1', name: 'Conta', type: 'conta_corrente' }], year, monthIndex);
    assert.equal(map.get(10)?.totalSaida, 100);
    assert.equal(map.get(11)?.totalSaida, 0);
});

test('buildDayDetailItems inclui fatura no vencimento', () => {
    const accounts = [{ id: 'c1', name: 'Nubank', type: 'cartao_credito', dueDay: 15, closeDay: 1 }];
    const expenses = [{ id: 'e1', amount: 50, date: '2025-12-20', accountId: 'c1' }];
    const onDue = buildDayDetailItems(expenses, [], accounts, 2026, 0, 15);
    const inv = onDue.find((i) => i.kind === 'invoice');
    assert.ok(inv);
    assert.equal(inv.amount, 50);
    const onPurchase = buildDayDetailItems(expenses, [], accounts, 2026, 0, 5);
    assert.equal(onPurchase.filter((i) => i.kind === 'expense').length, 0);
});

test('buildDayDetailItems marca entrada e saída pendente', () => {
    const accounts = [{ id: 'a1', name: 'Itaú', type: 'conta_corrente' }];
    const expenses = [
        { id: 'e1', amount: 200, date: '2026-12-01T12:00:00', accountId: 'a1', isPaid: false, description: 'Bruna' }
    ];
    const gains = [
        { id: 'g1', amount: 704, date: '2026-12-01T12:00:00', accountId: 'a1', isPaid: false, description: 'Caju' },
        { id: 'g2', amount: 100, date: '2026-12-01T12:00:00', accountId: 'a1', isPaid: true, description: 'OK' }
    ];
    const items = buildDayDetailItems(expenses, gains, accounts, 2026, 11, 1);
    const pendingOut = items.find((i) => i.id === 'exp-e1');
    const pendingIn = items.find((i) => i.id === 'gain-g1');
    const settledIn = items.find((i) => i.id === 'gain-g2');
    assert.equal(pendingOut?.pending, true);
    assert.equal(pendingOut?.status, 'Pendente');
    assert.equal(pendingIn?.pending, true);
    assert.equal(pendingIn?.status, 'Pendente');
    assert.equal(settledIn?.pending, false);
    assert.equal(settledIn?.status, 'Recebido');
});

test('buildDayDetailItems coloca empréstimo parcelado no vencimento do mês', () => {
    const accounts = [{ id: 'a1', name: 'Conta', type: 'conta_corrente' }];
    const expenses = [
        {
            id: 'e1',
            amount: 1200,
            date: '2026-10-05',
            accountId: 'a1',
            installmentCount: 3,
            description: 'Empréstimo'
        }
    ];
    const nov = buildDayDetailItems(expenses, [], accounts, 2026, 10, 5);
    assert.ok(nov.some((i) => i.id === 'exp-e1'), 'parcela de novembro no dia do vencimento');
    assert.equal(nov[0].amount, 400);
    const wrongDay = buildDayDetailItems(expenses, [], accounts, 2026, 10, 4);
    assert.equal(wrongDay.filter((i) => i.id === 'exp-e1').length, 0);
});

test('buildDayDetailItems extrato inclui viagem paga do cofrinho', () => {
    const accounts = [{ id: 'a1', name: 'Itaú', type: 'conta_corrente' }];
    const expenses = [
        {
            id: 'e1',
            amount: 350,
            date: '2026-11-12T12:00:00',
            accountId: 'a1',
            category: 'Viagens',
            description: 'Passaporte',
            paidFromCofrinho: true
        }
    ];
    const plain = buildDayDetailItems(expenses, [], accounts, 2026, 10, 12);
    assert.equal(plain.length, 0);
    const extrato = buildDayDetailItems(expenses, [], accounts, 2026, 10, 12, {
        includeCofrinhoOutflows: true
    });
    assert.equal(extrato.length, 1);
    assert.equal(extrato[0].paidFromCofrinho, true);
    assert.match(extrato[0].tag, /Cofrinho/);
});

test('buildInvoicesByDueDay omite fatura zerada', () => {
    const accounts = [
        { id: 'c1', name: 'Vazio', type: 'cartao_credito', dueDay: 10, closeDay: 1 },
        { id: 'c2', name: 'Ativo', type: 'cartao_credito', dueDay: 12, closeDay: 1 }
    ];
    const expenses = [{ id: 'e1', amount: 80, date: '2026-01-28', accountId: 'c2' }];
    const map = buildInvoicesByDueDay(accounts, expenses, 2026, 1);
    const all = [...map.values()].flat();
    assert.equal(all.length, 1);
    assert.equal(all[0].cardName, 'Ativo');
    assert.equal(all[0].amount, 80);
});