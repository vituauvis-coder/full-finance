/**
 * Fase 4 — bundle dist vs fonte TS (hook): mesmo JSON para mesmos dados.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { buildFinanceCanonicalPresentation } from '../../../../front/src/frentes/presentation/financeCanonicalPresentation.ts';
import { emptyFinanceData, checkingAccount, creditCard } from './finance-canonical-presentation.fixtures.js';

const PERIOD = 'month-11';
const YEAR = 2026;
const NOW = new Date(2026, 10, 15, 12, 0, 0, 0);

const distUrl = pathToFileURL(
    path.join(import.meta.dirname, '../../../dist/finance-canonical/index.mjs')
).href;

const sampleData = emptyFinanceData({
    userAccounts: [checkingAccount('acct-1'), creditCard('card-1', 'acct-1')],
    userExpenses: [
        {
            id: 'exp-1',
            amount: 120.5,
            date: '2026-11-08',
            isPaid: false,
            accountId: 'card-1',
            installments: 3,
            installmentIndex: 1
        }
    ],
    userGains: [
        { id: 'g1', amount: 4000, date: '2026-11-05', isPaid: true, category: 'Salário', accountId: 'acct-1' }
    ]
});

const params = { period: PERIOD, civilYear: YEAR, now: NOW, throughDay: 15 };

test('equivalência: dist bundle === fonte TS (snapshot JSON)', async () => {
    const fromSource = buildFinanceCanonicalPresentation(sampleData, params);
    const dist = await import(distUrl);
    assert.equal(typeof dist.buildFinanceCanonicalPresentation, 'function');
    const fromDist = dist.buildFinanceCanonicalPresentation(sampleData, params);
    assert.deepEqual(fromDist, fromSource);
});