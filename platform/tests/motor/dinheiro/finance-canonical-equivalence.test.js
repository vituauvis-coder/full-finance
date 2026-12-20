/**
 * Equivalência dist (esbuild) ≡ fonte platform — mesmos cenários homologados.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { buildFinanceCanonicalPresentation } from '../../../../platform/finance-canonical/src/frentes/presentation/financeCanonicalPresentation.ts';
import { emptyFinanceData, checkingAccount, creditCard } from './finance-canonical-presentation.fixtures.js';

const distUrl = pathToFileURL(
    path.join(import.meta.dirname, '../../../dist/finance-canonical/index.mjs')
).href;

const NOW = new Date(2026, 11, 20, 12, 0, 0, 0);
const LISBON_TRIP = '71111111-1111-1111-1111-111111111111';

async function fromDist(data, params) {
    const dist = await import(distUrl);
    return dist.buildFinanceCanonicalPresentation(data, params);
}

function assertSameJson(label, source, bundled) {
    assert.deepEqual(bundled, source, `dist divergiu: ${label}`);
}

const scenarios = [
    {
        name: 'cofrinhos: resumo vs lista principal',
        data: () =>
            emptyFinanceData({
                userAccounts: [checkingAccount('acct-1')],
                userExpenses: [
                    { id: 'exp-fix', amount: 100, date: '2026-12-05', isPaid: true, accountId: 'acct-1', isFixed: true },
                    {
                        id: 'exp-piggy',
                        amount: 50,
                        date: '2026-12-08',
                        isPaid: true,
                        accountId: 'acct-1',
                        isCofrinho: true,
                        category: 'Cofrinhos'
                    }
                ]
            }),
        params: { period: 'month-12', civilYear: 2026, now: NOW }
    },
    {
        name: 'renda: estorno e expectativa excluídos',
        data: () =>
            emptyFinanceData({
                userAccounts: [checkingAccount('acct-1')],
                userGains: [
                    { id: 'g1', amount: 3000, date: '2026-12-05', isPaid: true, category: 'Salário', accountId: 'acct-1' },
                    {
                        id: 'g3',
                        amount: 200,
                        date: '2026-12-10',
                        isPaid: true,
                        category: 'Reembolsos',
                        relatedExpenseId: 'exp-x',
                        description: 'Estorno parcial jantar',
                        accountId: 'acct-1'
                    }
                ]
            }),
        params: { period: 'month-12', civilYear: 2026, now: NOW }
    },
    {
        name: 'recorrente novembro em dezembro',
        data: () =>
            emptyFinanceData({
                userAccounts: [checkingAccount('acct-1')],
                userExpenses: [
                    {
                        id: 'exp-rec',
                        amount: 80,
                        date: '2026-11-15',
                        isPaid: true,
                        accountId: 'acct-1',
                        recurringMonthly: true,
                        installmentCount: 1
                    }
                ]
            }),
        params: { period: 'month-12', civilYear: 2026, now: NOW }
    },
    {
        name: 'parcelas cartão + fixa',
        data: () =>
            emptyFinanceData({
                userAccounts: [checkingAccount('acct-1'), creditCard('card-1', { linkedAccountId: 'acct-1' })],
                userGains: [
                    { id: 'g1', amount: 1000, date: '2026-12-01', isPaid: true, category: 'Salário', accountId: 'acct-1' }
                ],
                userExpenses: [
                    {
                        id: 'exp-fix',
                        amount: 200,
                        date: '2026-12-02',
                        isPaid: true,
                        accountId: 'acct-1',
                        isFixed: true
                    },
                    {
                        id: 'exp-card',
                        amount: 150,
                        date: '2026-12-03',
                        isPaid: true,
                        accountId: 'card-1',
                        installmentCount: 3,
                        installmentIndex: 1
                    }
                ]
            }),
        params: { period: 'month-12', civilYear: 2026, now: NOW, throughDay: 20 }
    },
    {
        name: 'competência jan/2027 throughDay 31',
        data: () => emptyFinanceData({ userAccounts: [checkingAccount('acct-1')] }),
        params: { period: 'month-1', civilYear: 2027, throughDay: 31, now: new Date(2027, 0, 15) }
    },
    {
        name: 'rateio aceito (pool)',
        data: () =>
            emptyFinanceData({
                userAccounts: [checkingAccount('acct-1'), checkingAccount('acct-2', { holderUserId: 'uid-b' })],
                userExpenses: [
                    {
                        id: 'exp-split',
                        amount: 120,
                        date: '2026-12-04',
                        isPaid: false,
                        accountId: 'acct-1',
                        splitGroupId: 'sg-1'
                    }
                ],
                expenseSplitRequests: {
                    outgoing: [
                        {
                            id: 'sr-1',
                            expenseId: 'exp-split',
                            status: 'accepted',
                            payerUserId: 'uid-b',
                            amount: 60
                        }
                    ],
                    incoming: []
                }
            }),
        params: { period: 'month-12', civilYear: 2026, now: NOW }
    },
    {
        name: 'viagem: conta pool / household',
        data: () =>
            emptyFinanceData({
                userProfile: { id: 'uid-a', name: 'A', currency: 'BRL', financePreferences: {}, householdId: 'hh-1' },
                userAccounts: [checkingAccount('acct-1', { holderUserId: 'uid-a', tripId: LISBON_TRIP })],
                userExpenses: [
                    {
                        id: 'exp-trip',
                        amount: 400,
                        date: '2026-12-06',
                        isPaid: true,
                        accountId: 'acct-1',
                        tripId: LISBON_TRIP
                    }
                ]
            }),
        params: { period: 'month-12', civilYear: 2026, now: NOW }
    }
];

test('equivalência dist: matriz de cenários homologados', async () => {
    for (const scenario of scenarios) {
        const data = scenario.data();
        const source = buildFinanceCanonicalPresentation(data, scenario.params);
        const bundled = await fromDist(data, scenario.params);
        assertSameJson(scenario.name, source, bundled);
    }
});