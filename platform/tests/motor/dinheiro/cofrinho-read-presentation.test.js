import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCofrinhoReadPresentation } from '../../../../platform/finance-canonical/src/frentes/cofrinho/cofrinhoReadPresentation.ts';
import { buildCofrinhoReadPresentationFromBundle } from '../../../../back/finance-canonical-loader.js';

const UID_A = 'uid-a';
const UID_B = 'uid-b';

function baseData(overrides = {}) {
    return {
        userProfile: { id: UID_A, name: 'A', currency: 'BRL', financePreferences: {} },
        userAccounts: [
            { id: 'acct-1', name: 'CC', type: 'conta_corrente', balance: 0, initialBalance: 0, isPrimaryCash: true }
        ],
        userExpenses: [],
        userGains: [],
        cofrinhoBuckets: [
            { id: 'b-long', name: 'Longo prazo', kind: 'longo_prazo', userId: UID_A, sortOrder: 1 }
        ],
        cofrinhoApplications: [],
        cofrinhoMonthlyBalances: [],
        cofrinhoBucketGoals: [],
        expenseSplitRequests: { outgoing: [], incoming: [] },
        cofrinhoTripPayloadOutflows: [],
        ...overrides
    };
}

test('escopo: despesa de outro uid não entra no total aportado', () => {
    const data = baseData({
        userExpenses: [
            {
                id: 'e-own',
                amount: 100,
                date: '2026-12-05',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'Longo prazo',
                isCofrinho: true,
                userId: UID_A
            },
            {
                id: 'e-peer',
                amount: 4000,
                date: '2026-12-06',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'Longo prazo',
                isCofrinho: true,
                userId: UID_B
            }
        ]
    });
    const scoped = buildCofrinhoReadPresentation(data, { userId: UID_A });
    const unscoped = buildCofrinhoReadPresentation(
        { ...data, userExpenses: data.userExpenses },
        { userId: UID_A }
    );
    assert.equal(scoped.summary.totalContributed, '100.00');
    const allExpenses = baseData({
        userExpenses: data.userExpenses,
        userProfile: { id: UID_A }
    });
    const manualHeroPeer = buildCofrinhoReadPresentation(allExpenses, {
        userId: UID_A
    });
    assert.equal(manualHeroPeer.summary.totalContributed, '100.00');
    assert.equal(unscoped.summary.totalContributed, '100.00');
});

test('pool: pendente por mês sem dupla contagem na distribuição', () => {
    const data = baseData({
        userExpenses: [
            {
                id: 'pool-1',
                amount: 250,
                date: '2026-11-10',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'Pool',
                isCofrinho: true
            }
        ],
        cofrinhoApplications: [
            {
                id: 'app-1',
                bucketId: 'b-long',
                amount: 250,
                referenceMonth: '2026-11',
                allocatedExpenseId: 'alloc-1',
                accountId: 'acct-1'
            }
        ]
    });
    data.userExpenses.push({
        id: 'alloc-1',
        amount: 250,
        date: '2026-11-15',
        isPaid: true,
        accountId: 'acct-1',
        category: 'Cofrinhos',
        subcategory: 'Longo prazo',
        isCofrinho: true
    });
    const pres = buildCofrinhoReadPresentation(data, { userId: UID_A });
    assert.equal(pres.summary.totalContributed, '250.00');
    assert.ok(parseFloat(pres.pool.pendingTotal) >= 0);
});

test('dist ≡ platform: loader bundle', async () => {
    const data = baseData({
        userExpenses: [
            {
                id: 'e1',
                amount: 50,
                date: '2026-12-01',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'Longo prazo',
                isCofrinho: true
            }
        ]
    });
    const src = buildCofrinhoReadPresentation(data, { userId: UID_A });
    const dist = await buildCofrinhoReadPresentationFromBundle(data, { userId: UID_A });
    assert.deepEqual(dist, src);
});

test('viagem: totais bruto gasto C vs saldo remaining', () => {
    const data = baseData({
        cofrinhoBuckets: [
            { id: 'b-trip', name: 'Viagem', kind: 'viagem', userId: UID_A, tripId: 'trip-1', sortOrder: 1 }
        ],
        userExpenses: [
            {
                id: 'ap',
                amount: 1000,
                date: '2026-12-01',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'Viagem',
                tripId: 'trip-1',
                isCofrinho: true
            },
            {
                id: 'gc',
                amount: 300,
                date: '2026-12-10',
                isPaid: true,
                paidFromCofrinho: true,
                category: 'Viagens',
                tripId: 'trip-1'
            }
        ]
    });
    const pres = buildCofrinhoReadPresentation(data, { userId: UID_A });
    assert.equal(pres.trips.length, 1);
    assert.equal(pres.trips[0].totals.aportes, '1000.00');
    assert.equal(pres.trips[0].totals.gastosCofrinho, '300.00');
    assert.equal(pres.trips[0].totals.remaining, '700.00');
});