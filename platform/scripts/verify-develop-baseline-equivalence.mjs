#!/usr/bin/env node
/**
 * Equivalência financeira: origin/develop (pré-Fase 4) vs HEAD (platform + dist).
 * Falha se qualquer JSON divergir (extração arquitetural não pode alterar regras).
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const baselineSha = process.env.BASELINE_SHA || 'bf2e40b';
const baselineWorktree = path.join(path.dirname(root), 'mm-baseline-pre-phase4');

const scenarios = [
    {
        id: 'cofrinhos',
        data: {
            userAccounts: [{ id: 'acct-1', name: 'CC', type: 'conta_corrente', balance: 0, initialBalance: 0, isPrimaryCash: true, holderUserId: 'uid-a' }],
            userExpenses: [
                { id: 'exp-fix', amount: 100, date: '2026-12-05', isPaid: true, accountId: 'acct-1', isFixed: true },
                { id: 'exp-piggy', amount: 50, date: '2026-12-08', isPaid: true, accountId: 'acct-1', isCofrinho: true, category: 'Cofrinhos' }
            ]
        },
        params: { period: 'month-12', civilYear: 2026, now: '2026-12-20T15:00:00.000Z' }
    },
    {
        id: 'recorrente-nov-dez',
        data: {
            userAccounts: [{ id: 'acct-1', name: 'CC', type: 'conta_corrente', balance: 0, initialBalance: 0, isPrimaryCash: true, holderUserId: 'uid-a' }],
            userExpenses: [
                { id: 'exp-rec', amount: 80, date: '2026-11-15', isPaid: true, accountId: 'acct-1', recurringMonthly: true, installmentCount: 1 }
            ]
        },
        params: { period: 'month-12', civilYear: 2026, now: '2026-12-20T15:00:00.000Z' }
    },
    {
        id: 'parcelas-cartao',
        data: {
            userAccounts: [
                { id: 'acct-1', name: 'CC', type: 'conta_corrente', balance: 0, initialBalance: 0, isPrimaryCash: true, holderUserId: 'uid-a' },
                { id: 'card-1', name: 'Card', type: 'cartao_credito', dueDay: 10, closeDay: 1, linkedAccountId: 'acct-1' }
            ],
            userGains: [{ id: 'g1', amount: 1000, date: '2026-12-01', isPaid: true, category: 'Salário', accountId: 'acct-1' }],
            userExpenses: [
                { id: 'exp-card', amount: 150, date: '2026-12-03', isPaid: true, accountId: 'card-1', installmentCount: 3, installmentIndex: 1 }
            ]
        },
        params: { period: 'month-12', civilYear: 2026, throughDay: 20, now: '2026-12-20T15:00:00.000Z' }
    },
    {
        id: 'jan-2027-through-31',
        data: { userAccounts: [{ id: 'acct-1', name: 'CC', type: 'conta_corrente', balance: 0, initialBalance: 0, isPrimaryCash: true, holderUserId: 'uid-a' }] },
        params: { period: 'month-1', civilYear: 2027, throughDay: 31, now: '2027-01-15T15:00:00.000Z' }
    },
    {
        id: 'nov-2026',
        data: {
            userAccounts: [{ id: 'acct-1', name: 'CC', type: 'conta_corrente', balance: 0, initialBalance: 0, isPrimaryCash: true, holderUserId: 'uid-a' }],
            userGains: [{ id: 'g1', amount: 4000, date: '2026-11-05', isPaid: true, category: 'Salário', accountId: 'acct-1' }]
        },
        params: { period: 'month-11', civilYear: 2026, throughDay: 30, now: '2026-11-25T15:00:00.000Z' }
    },
    {
        id: 'rateio-pool',
        data: {
            userAccounts: [
                { id: 'acct-1', name: 'CC', type: 'conta_corrente', balance: 0, initialBalance: 0, isPrimaryCash: true, holderUserId: 'uid-a' },
                { id: 'acct-2', name: 'CC2', type: 'conta_corrente', balance: 0, initialBalance: 0, holderUserId: 'uid-b' }
            ],
            userExpenses: [{ id: 'exp-split', amount: 120, date: '2026-12-04', isPaid: false, accountId: 'acct-1', splitGroupId: 'sg-1' }],
            expenseSplitRequests: {
                outgoing: [{ id: 'sr-1', expenseId: 'exp-split', status: 'accepted', payerUserId: 'uid-b', amount: 60 }],
                incoming: []
            }
        },
        params: { period: 'month-12', civilYear: 2026, now: '2026-12-20T15:00:00.000Z' }
    }
];

function ensureBaselineWorktree() {
    if (!fs.existsSync(path.join(baselineWorktree, '.git'))) {
        const r = spawnSync('git', ['worktree', 'add', baselineWorktree, baselineSha], { cwd: root, stdio: 'inherit' });
        if (r.status !== 0) process.exit(r.status ?? 1);
    }
}

function runnerSource(kind, repoRoot) {
    const presentation = path.join(
        repoRoot,
        kind === 'baseline'
            ? 'front/src/frentes/presentation/financeCanonicalPresentation.ts'
            : 'platform/finance-canonical/src/frentes/presentation/financeCanonicalPresentation.ts'
    );
    return `
import { buildFinanceCanonicalPresentation } from '${pathToFileURL(presentation).href}';
const scenarios = ${JSON.stringify(scenarios)};
function emptyFinanceData(overrides = {}) {
  return {
    userProfile: { id: 'uid-a', name: 'User', currency: 'BRL', financePreferences: {} },
    userAccounts: [],
    userExpenses: [],
    userGains: [],
    expenseSplitRequests: { outgoing: [], incoming: [] },
    cofrinhoBuckets: [],
    cofrinhoApplications: [],
    cofrinhoMonthlyBalances: [],
    ...overrides
  };
}
const out = [];
for (const s of scenarios) {
  const data = emptyFinanceData(s.data);
  const params = { ...s.params, now: new Date(s.params.now) };
  const pres = buildFinanceCanonicalPresentation(data, params);
  out.push({ id: s.id, pres });
}
console.log(JSON.stringify(out));
`;
}

function runBaseline() {
    ensureBaselineWorktree();
    const runner = path.join(baselineWorktree, 'platform/scripts/.equiv-runner-baseline.mjs');
    fs.mkdirSync(path.dirname(runner), { recursive: true });
    fs.writeFileSync(runner, runnerSource('baseline', baselineWorktree));
    const hook = path.join(baselineWorktree, 'platform/scripts/register-front-ts-hook.mjs');
    const r = spawnSync(
        process.execPath,
        ['--import', hook, runner],
        { cwd: baselineWorktree, encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '' } }
    );
    if (r.status !== 0) {
        console.error(r.stderr || r.stdout);
        process.exit(r.status ?? 1);
    }
    return JSON.parse(r.stdout.trim());
}

async function runCurrent() {
    const { buildFinanceCanonicalPresentation } = await import(
        pathToFileURL(path.join(root, 'platform/finance-canonical/src/frentes/presentation/financeCanonicalPresentation.ts')).href
    );
    const dist = await import(pathToFileURL(path.join(root, 'platform/dist/finance-canonical/index.mjs')).href);
    const out = [];
    for (const s of scenarios) {
        const data = {
            userProfile: { id: 'uid-a', name: 'User', currency: 'BRL', financePreferences: {} },
            userAccounts: [],
            userExpenses: [],
            userGains: [],
            expenseSplitRequests: { outgoing: [], incoming: [] },
            cofrinhoBuckets: [],
            cofrinhoApplications: [],
            cofrinhoMonthlyBalances: [],
            ...s.data
        };
        const params = { ...s.params, now: new Date(s.params.now) };
        const presSource = buildFinanceCanonicalPresentation(data, params);
        const presDist = dist.buildFinanceCanonicalPresentation(data, params);
        assert.deepEqual(presDist, presSource, `platform !== dist: ${s.id}`);
        out.push({ id: s.id, pres: presSource });
    }
    return out;
}

const baseline = runBaseline();
const current = await runCurrent();
const baseMap = new Map(baseline.map((r) => [r.id, r.pres]));
for (const row of current) {
    const before = baseMap.get(row.id);
    assert.ok(before, `cenário ausente no baseline: ${row.id}`);
    assert.deepEqual(row.pres, before, `divergência financeira vs develop ${baselineSha}: ${row.id}`);
}
console.log(`OK: ${current.length} cenários — develop/${baselineSha} ≡ platform ≡ dist`);