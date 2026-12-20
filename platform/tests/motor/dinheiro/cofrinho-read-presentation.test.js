import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCofrinhoMonthlyYieldEvents } from '@motor/dinheiro/cofrinho-monthly-yield.js';
import { normalizeCofrinhoBundleParts } from '../../../../back/finance-data-normalize.js';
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

test('pool: pendente reflete saldo pool pós-FIFO (integral e parcial)', () => {
    const allocated = {
        id: 'alloc-1',
        amount: 250,
        date: '2026-11-15',
        isPaid: true,
        accountId: 'acct-1',
        category: 'Cofrinhos',
        subcategory: 'Longo prazo',
        isCofrinho: true
    };
    const fullFifo = baseData({
        userExpenses: [
            {
                id: 'pool-1',
                amount: 0,
                date: '2026-11-10',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'Pool',
                isCofrinho: true
            },
            allocated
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
    const full = buildCofrinhoReadPresentation(fullFifo, { userId: UID_A });
    assert.equal(full.summary.totalContributed, '250.00');
    assert.equal(full.pool.pendingTotal, '0.00');
    assert.equal(full.buckets[0].grossInflowThroughMonth, '250.00');
    assert.equal(full.buckets[0].netContributed, '250.00');

    const partialFifo = baseData({
        userExpenses: [
            {
                id: 'pool-2',
                amount: 150,
                date: '2026-11-20',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'Pool',
                isCofrinho: true
            },
            { ...allocated, id: 'alloc-2', amount: 250 }
        ],
        cofrinhoApplications: [
            {
                id: 'app-2',
                bucketId: 'b-long',
                amount: 250,
                referenceMonth: '2026-11',
                allocatedExpenseId: 'alloc-2',
                accountId: 'acct-1'
            }
        ]
    });
    const partial = buildCofrinhoReadPresentation(partialFifo, { userId: UID_A });
    assert.equal(partial.pool.pendingTotal, '150.00');
    assert.equal(partial.pool.pendingByMonth[0].amount, '150.00');
    assert.equal(partial.summary.totalContributed, '250.00');
});

test('pool: sem dupla contagem quando pool e espelho coexistem no bundle legado', () => {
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
    assert.equal(pres.pool.pendingTotal, '250.00');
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

test('userId vazio falha sem fallback de profile', () => {
    const data = baseData();
    assert.throws(
        () => buildCofrinhoReadPresentation(data, { userId: '' }),
        /obrigatório/i
    );
});

test('throughYearMonth inválido rejeita competência', () => {
    const data = baseData();
    assert.throws(
        () => buildCofrinhoReadPresentation(data, { userId: UID_A, throughYearMonth: '2026-13' }),
        /inválido/i
    );
    assert.throws(
        () => buildCofrinhoReadPresentation(data, { userId: UID_A, throughYearMonth: 'bad' }),
        /inválido/i
    );
});

test('rendimento: referenceMonth como Date (PostgreSQL) e ISO equivalentes', () => {
    const snapBase = {
        id: 'bal-nov',
        bucketId: 'b-long',
        principalAmount: 100,
        balanceWithYield: 108,
        accountId: 'acct-1'
    };
    const pgDate = new Date('2026-11-01T00:00:00.000Z');
    const motorEvents = buildCofrinhoMonthlyYieldEvents([
        { ...snapBase, referenceMonth: pgDate }
    ]);
    assert.equal(motorEvents.length, 1);
    assert.equal(motorEvents[0].yearMonth, '2026-11');
    assert.equal(motorEvents[0].amount, 8);

    const data = baseData({
        cofrinhoMonthlyBalances: [{ ...snapBase, referenceMonth: pgDate }],
        userExpenses: [
            {
                id: 'e-in',
                amount: 100,
                date: '2026-11-05',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'Longo prazo',
                isCofrinho: true
            }
        ]
    });
    const normalized = { ...data, ...normalizeCofrinhoBundleParts(data) };
    assert.match(String(normalized.cofrinhoMonthlyBalances[0].referenceMonth), /^2026-11-/);

    const pres = buildCofrinhoReadPresentation(normalized, { userId: UID_A });
    assert.equal(pres.summary.totalYield, '8.00');
    assert.equal(pres.summary.totalAccumulated, '108.00');
    assert.ok(pres.yieldHistory.length >= 1);
    assert.ok(pres.ledger.rows.some((r) => r.isYield));

    const isoData = baseData({
        cofrinhoMonthlyBalances: [{ ...snapBase, referenceMonth: '2026-11-01' }]
    });
    const isoPres = buildCofrinhoReadPresentation(
        { ...isoData, ...normalizeCofrinhoBundleParts(isoData) },
        { userId: UID_A }
    );
    assert.equal(isoPres.summary.totalYield, pres.summary.totalYield);

    const zString = baseData({
        cofrinhoMonthlyBalances: [{ ...snapBase, referenceMonth: '2026-11-01T00:00:00.000Z' }]
    });
    const zPres = buildCofrinhoReadPresentation(
        { ...zString, ...normalizeCofrinhoBundleParts(zString) },
        { userId: UID_A }
    );
    assert.equal(zPres.summary.totalYield, pres.summary.totalYield);
});

test('rendimento respeita corte por competência nas caixinhas', () => {
    const data = baseData({
        cofrinhoMonthlyBalances: [
            {
                id: 'bal-jan',
                bucketId: 'b-long',
                referenceMonth: '2026-01',
                principalAmount: 100,
                balanceWithYield: 110,
                accountId: 'acct-1'
            },
            {
                id: 'bal-mar',
                bucketId: 'b-long',
                referenceMonth: '2026-03',
                principalAmount: 100,
                balanceWithYield: 115,
                accountId: 'acct-1'
            }
        ],
        userExpenses: [
            {
                id: 'e1',
                amount: 100,
                date: '2026-01-05',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'Longo prazo',
                isCofrinho: true
            }
        ]
    });
    const jan = buildCofrinhoReadPresentation(data, {
        userId: UID_A,
        throughYearMonth: '2026-01'
    });
    const mar = buildCofrinhoReadPresentation(data, {
        userId: UID_A,
        throughYearMonth: '2026-03'
    });
    assert.equal(jan.buckets[0].yieldThroughMonth, '10.00');
    assert.equal(mar.buckets[0].yieldThroughMonth, '15.00');
    assert.equal(jan.meta.version, 2);
    assert.ok(jan.ledger.rows.length >= 1);
    assert.ok(jan.annualChart.points.length === 12);
});

test('household: caixinha do colega não mistura aportes no hero', () => {
    const data = baseData({
        cofrinhoBuckets: [
            { id: 'b-a', name: 'A', kind: 'longo_prazo', userId: UID_A, sortOrder: 1 },
            { id: 'b-b', name: 'B', kind: 'longo_prazo', userId: UID_B, sortOrder: 2 }
        ],
        userExpenses: [
            {
                id: 'ea',
                amount: 80,
                date: '2026-12-01',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'A',
                isCofrinho: true,
                userId: UID_A
            },
            {
                id: 'eb',
                amount: 320,
                date: '2026-12-02',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'B',
                isCofrinho: true,
                userId: UID_B
            }
        ]
    });
    const pres = buildCofrinhoReadPresentation(data, { userId: UID_A });
    assert.equal(pres.summary.totalContributed, '80.00');
    assert.equal(pres.buckets.length, 2);
});

test('viagem: officialTripFinanceOnly omite viagem não autorizada', () => {
    const data = baseData({
        cofrinhoBuckets: [
            { id: 'b-trip', name: 'Trip', kind: 'viagem', userId: UID_A, tripId: 'trip-secret', sortOrder: 1 }
        ],
        userExpenses: [
            {
                id: 'hidden-aporte',
                amount: 999,
                date: '2026-12-01',
                isPaid: true,
                category: 'Cofrinhos',
                subcategory: 'Trip',
                tripId: 'trip-secret',
                isCofrinho: true
            }
        ]
    });
    const strict = buildCofrinhoReadPresentation(data, {
        userId: UID_A,
        tripFinanceByTripId: { 'trip-secret': null },
        officialTripFinanceOnly: true
    });
    assert.equal(strict.trips.length, 0);
    const loose = buildCofrinhoReadPresentation(data, { userId: UID_A });
    assert.equal(loose.trips[0].totals.aportes, '999.00');
});

test('viagem: totais aportes via view oficial (pool / allocatedExpenseId)', () => {
    const data = baseData({
        cofrinhoBuckets: [
            { id: 'b-trip', name: 'Lisboa', kind: 'viagem', userId: UID_A, tripId: 'trip-1', sortOrder: 1 }
        ],
        userExpenses: [
            {
                id: 'gc',
                amount: 90,
                date: '2026-12-12',
                isPaid: true,
                paidFromCofrinho: true,
                category: 'Viagens',
                tripId: 'trip-1'
            }
        ]
    });
    const pres = buildCofrinhoReadPresentation(data, {
        userId: UID_A,
        tripFinanceByTripId: {
            'trip-1': {
                lines: [
                    {
                        id: 'alloc-pool',
                        ledgerKind: 'aporte',
                        amount: 500,
                        date: '2026-12-01',
                        source: 'finance'
                    },
                    {
                        id: 'gc',
                        ledgerKind: 'gasto_cofrinho',
                        amount: 90,
                        date: '2026-12-12',
                        source: 'finance'
                    }
                ]
            }
        }
    });
    assert.equal(pres.trips[0].totals.aportes, '500.00');
    assert.equal(pres.trips[0].totals.gastosCofrinho, '90.00');
    assert.equal(pres.trips[0].totals.remaining, '410.00');
});

test('viagem: aporte via pool (tripId) reconhecido no orçamento financeiro', () => {
    const data = baseData({
        cofrinhoBuckets: [
            { id: 'b-trip', name: 'Lisboa', kind: 'viagem', userId: UID_A, tripId: 'trip-1', sortOrder: 1 }
        ],
        userExpenses: [
            {
                id: 'alloc-trip',
                amount: 500,
                date: '2026-12-05',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'Lisboa',
                tripId: 'trip-1',
                isCofrinho: true,
                allocationParentId: 'pool-trip'
            }
        ]
    });
    const pres = buildCofrinhoReadPresentation(data, { userId: UID_A });
    assert.equal(pres.trips[0].totals.aportes, '500.00');
    assert.equal(pres.trips[0].linkedBucketNetWithYield, '500.00');
    assert.equal(pres.buckets[0].grossInflowThroughMonth, '500.00');
});

test('viagem: gasto C legado (subcategoria) reduz líquido da caixinha via movementLedger', () => {
    const data = baseData({
        cofrinhoBuckets: [
            { id: 'b-trip', name: 'Lisboa', kind: 'viagem', userId: UID_A, tripId: 'trip-1', sortOrder: 1 }
        ],
        userExpenses: [
            {
                id: 'ap',
                amount: 500,
                date: '2026-12-01',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'Lisboa',
                tripId: 'trip-1',
                isCofrinho: true
            },
            {
                id: 'gc-legacy',
                amount: 120,
                date: '2026-12-12',
                isPaid: true,
                paidFromCofrinho: true,
                category: 'Viagens',
                subcategory: 'Lisboa'
            }
        ]
    });
    const pres = buildCofrinhoReadPresentation(data, { userId: UID_A });
    assert.equal(pres.buckets[0].netContributed, '380.00');
    assert.equal(pres.buckets[0].grossInflowThroughMonth, '500.00');
    assert.equal(pres.trips[0].totals.gastosCofrinho, '0.00');
    assert.equal(pres.trips[0].totals.remaining, '500.00');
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
    assert.equal(pres.trips[0].financeLines.every((l) => l.ledgerKind === 'aporte' || l.ledgerKind === 'gasto_cofrinho'), true);
    assert.equal(pres.trips[0].linkedBucketNetWithYield, '700.00');
    assert.equal(pres.buckets[0].grossInflowThroughMonth, '1000.00');
    assert.equal(pres.buckets[0].netContributed, '700.00');
});

test('extrato e hero: semânticas distintas documentadas', () => {
    const data = baseData({
        userExpenses: [
            {
                id: 'e-in',
                amount: 100,
                date: '2026-12-01',
                isPaid: true,
                accountId: 'acct-1',
                category: 'Cofrinhos',
                subcategory: 'Longo prazo',
                isCofrinho: true
            }
        ]
    });
    const pres = buildCofrinhoReadPresentation(data, { userId: UID_A, throughYearMonth: '2026-06' });
    assert.equal(pres.meta.semantics.hero.startsWith('ledger-net'), true);
    assert.equal(pres.meta.semantics.buckets.includes('throughYearMonth'), true);
    const inRows = pres.ledger.rows.filter((r) => r.kind === 'in' && !r.isYield);
    assert.ok(inRows.length >= 1);
});