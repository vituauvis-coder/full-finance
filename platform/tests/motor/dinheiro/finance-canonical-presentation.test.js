import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildFinanceCanonicalPresentation, buildFinanceCanonicalPresentationReferenceChecks } from '../../../../front/src/frentes/presentation/financeCanonicalPresentation.ts';
import { compareWebDashboardToCanonicalPresentation } from '../../../../front/src/frentes/presentation/financeCanonicalWebParity.ts';
import { computeDashboardMetrics } from '../../../../front/src/frentes/dashboard/domain/dashboardMetrics.ts';
import { computeMonthWalletFlowTotals } from '../../../../front/src/frentes/dashboard/domain/monthWalletFlow.ts';
import { parseCanonicalCivilPeriod } from '../../../../front/src/frentes/presentation/canonicalPeriod.ts';
import { DEFAULT_DASHBOARD_FACETS } from '../../../../front/src/frentes/dashboard/domain/dashboardFacetStorage.ts';
import { gainsWithSyntheticExpectedSplits } from '../../../../front/src/frentes/dashboard/domain/syntheticSplitGains.ts';
import { gainCountsAsIncome } from '../../../../front/src/frentes/dinheiro/domain/gainIncome.ts';
import { isGainFixedCategory } from '../../../../front/src/frentes/dinheiro/domain/gainSummaryStats.ts';
import { emptyFinanceData, checkingAccount, creditCard } from './finance-canonical-presentation.fixtures.js';

const PERIOD = 'month-12';
const YEAR = 2026;
const NOW = new Date(2026, 11, 20, 12, 0, 0, 0);

function build(params, data) {
    return buildFinanceCanonicalPresentation(data, {
        period: PERIOD,
        civilYear: YEAR,
        now: NOW,
        ...params
    });
}

test('paridade: saídas resumo inclui cofrinhos; lista principal não', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1')],
        userExpenses: [
            {
                id: 'exp-fix',
                amount: 100,
                date: '2026-12-05',
                isPaid: true,
                accountId: 'acct-1',
                isFixed: true
            },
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
    });
    const pres = build({}, data);
    const checks = buildFinanceCanonicalPresentationReferenceChecks(data, {
        period: PERIOD,
        civilYear: YEAR,
        now: NOW
    });
    assert.equal(checks.checks.summaryEqualsFlowTotalOut, true);
    assert.equal(checks.checks.bucketsSumApproxSummary, true);
    assert.ok(parseFloat(pres.outflows.summaryTotal.amount) > parseFloat(pres.outflows.ledgerMainTotal.amount));
    assert.equal(pres.outflows.buckets.cofrinhos.amount, '50.00');
});

test('renda: estorno de rateio e expectativa não entram; salário e VR são fixos', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1')],
        userGains: [
            { id: 'g1', amount: 3000, date: '2026-12-05', isPaid: true, category: 'Salário', accountId: 'acct-1' },
            { id: 'g2', amount: 700, date: '2026-12-05', isPaid: true, category: 'VR', accountId: 'acct-1' },
            {
                id: 'g3',
                amount: 200,
                date: '2026-12-10',
                isPaid: true,
                category: 'Reembolsos',
                relatedExpenseId: 'exp-x',
                description: 'Estorno parcial jantar',
                accountId: 'acct-1'
            },
            {
                id: 'g4',
                amount: 99,
                date: '2026-12-11',
                isPaid: true,
                category: 'Outros',
                description: 'Expectativa de estorno viagem',
                accountId: 'acct-1'
            }
        ]
    });
    const pres = build({}, data);
    assert.equal(pres.income.total.amount, '3700.00');
    assert.equal(pres.income.fixed.amount, '3700.00');
    assert.equal(pres.income.extra.amount, '0.00');
    assert.equal(gainCountsAsIncome(data.userGains[2]), false);
    assert.equal(isGainFixedCategory('VR'), true);
});

test('despesa recorrente mensal com data em novembro aparece em dezembro (fixa)', () => {
    const data = emptyFinanceData({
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
    });
    const pres = build({}, data);
    assert.equal(pres.outflows.buckets.fixed.amount, '80.00');
    assert.equal(pres.outflows.buckets.extras.amount, '0.00');
});

test('balanço = entradas − fixas − faturas (fórmula preservada)', () => {
    const data = emptyFinanceData({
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
                installmentCount: 1
            }
        ]
    });
    const pres = build({}, data);
    const civil = parseCanonicalCivilPeriod(PERIOD);
    const flow = computeMonthWalletFlowTotals(
        data.userExpenses,
        data.userAccounts,
        civil.internalPeriod,
        YEAR,
        data.expenseSplitRequests
    );
    const gainsForIncome = gainsWithSyntheticExpectedSplits({
        period: civil.internalPeriod,
        civilYear: YEAR,
        gains: data.userGains,
        expenses: data.userExpenses,
        accounts: data.userAccounts,
        splitBundle: data.expenseSplitRequests
    });
    const dash = computeDashboardMetrics({
        period: civil.internalPeriod,
        civilYear: YEAR,
        facets: DEFAULT_DASHBOARD_FACETS,
        gains: data.userGains,
        gainsForIncome,
        expenses: data.userExpenses,
        accounts: data.userAccounts,
        currency: 'BRL',
        splitBundle: data.expenseSplitRequests,
        financeData: data,
        expenseTotalSource: 'saidas-list',
        balanceMode: 'month-flow'
    });
    const expectedBal = (1000 - flow.mandatoryOut).toFixed(2);
    assert.equal(pres.balance.amount, expectedBal);
    assert.ok(dash.projectionReady);
});

test('throughDay=31 em janeiro/2027 não cai para 28 (fevereiro)', () => {
    const data = emptyFinanceData({ userAccounts: [checkingAccount('acct-1')] });
    const pres = buildFinanceCanonicalPresentation(data, {
        period: 'month-1',
        civilYear: 2027,
        throughDay: 31,
        now: NOW
    });
    assert.equal(pres.meta.civilMonth, 1);
    assert.equal(pres.meta.monthIndex, 0);
    assert.equal(pres.meta.throughDay, 31);
});

test('meta: month-12 expõe civilMonth 12 e monthIndex 11', () => {
    const data = emptyFinanceData({ userAccounts: [checkingAccount('acct-1')] });
    const pres = build({}, data);
    assert.equal(pres.meta.period, 'month-12');
    assert.equal(pres.meta.civilMonth, 12);
    assert.equal(pres.meta.monthIndex, 11);
});

test('availableCash usa regra da Carteira (secundária 0 sem entrada no mês)', () => {
    const data = emptyFinanceData({
        userAccounts: [
            checkingAccount('primary', { balance: 99999, initialBalance: 99999, isPrimaryCash: true }),
            checkingAccount('secondary', { balance: 88888, initialBalance: 88888, isPrimaryCash: false })
        ]
    });
    const pres = build({}, data);
    const byId = new Map(pres.availableCash.byAccount.map((a) => [a.accountId, parseFloat(a.amount)]));
    assert.notEqual(byId.get('primary'), 99999);
    assert.equal(byId.get('secondary') ?? 0, 0);
});

test('benefício no catálogo não replica saldo persistido bruto', () => {
    const data = emptyFinanceData({
        userAccounts: [
            checkingAccount('acct-1', { balance: 500, initialBalance: 500 }),
            {
                id: 'ben-1',
                name: 'Vale refeição',
                type: 'refeicao',
                balance: 9999,
                initialBalance: 9999
            }
        ],
        userGains: []
    });
    const pres = build({}, data);
    const ben = pres.availableCash.byAccount.find((a) => a.accountId === 'ben-1');
    if (ben) {
        assert.notEqual(ben.amount, '9999.00');
    }
});

test('arredondamento: resumo − lista principal ≈ cofrinhos (tolerância 0,02)', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1')],
        userExpenses: [
            { id: 'a', amount: 33.33, date: '2026-12-01', isPaid: true, accountId: 'acct-1', isFixed: true },
            { id: 'b', amount: 33.34, date: '2026-12-02', isPaid: true, accountId: 'acct-1', isFixed: true },
            {
                id: 'c',
                amount: 1000,
                date: '2026-12-03',
                isPaid: true,
                accountId: 'acct-1',
                isCofrinho: true,
                category: 'Cofrinhos'
            }
        ]
    });
    const checks = buildFinanceCanonicalPresentationReferenceChecks(data, {
        period: PERIOD,
        civilYear: YEAR,
        now: NOW
    });
    assert.equal(checks.checks.summaryMinusLedgerEqualsCofrinhosApprox, true);
});

test('exceção: estorno de empréstimo na folha conta como renda', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1')],
        userGains: [
            { id: 'g1', amount: 5000, date: '2026-12-05', isPaid: true, category: 'Salário', accountId: 'acct-1' },
            {
                id: 'g2',
                amount: 350,
                date: '2026-12-05',
                isPaid: true,
                category: 'Salário',
                description: 'Estorno empréstimo consignado',
                accountId: 'acct-1'
            }
        ]
    });
    const pres = build({}, data);
    assert.equal(pres.income.total.amount, '5350.00');
});

test('rateio aceito FULL reduz contribuição na saída do mês', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1')],
        userExpenses: [
            {
                id: 'exp-dinner',
                amount: 200,
                date: '2026-12-07',
                isPaid: true,
                accountId: 'acct-1',
                installmentCount: 1
            }
        ],
        expenseSplitRequests: {
            outgoing: [
                {
                    id: 'split-1',
                    status: 'ACCEPTED',
                    splitScope: 'FULL_EXPENSE',
                    sourceExpenseId: 'exp-dinner',
                    amount: 100
                }
            ],
            incoming: []
        }
    });
    const pres = build({}, data);
    assert.equal(pres.outflows.ledgerMainTotal.amount, '100.00');
});

test('compra parcelada 12×: só a parcela de dezembro entra no período', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1'), creditCard('card-1', { linkedAccountId: 'acct-1' })],
        userExpenses: [
            {
                id: 'exp-shop',
                amount: 1200,
                date: '2026-01-10',
                isPaid: true,
                accountId: 'card-1',
                installmentCount: 12
            }
        ]
    });
    const pres = build({}, data);
    assert.equal(pres.outflows.buckets.invoices.amount, '100.00');
});

test('entradas pagas e pendentes na composição canônica', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1')],
        userGains: [
            { id: 'g1', amount: 100, date: '2026-12-01', isPaid: true, category: 'Salário', accountId: 'acct-1' },
            { id: 'g2', amount: 50, date: '2026-12-15', isPaid: false, category: 'Freela', accountId: 'acct-1' }
        ]
    });
    const pres = build({}, data);
    assert.equal(pres.income.total.amount, '150.00');
    assert.equal(pres.income.total.received, '100.00');
    assert.equal(pres.income.total.pending, '50.00');
    assert.equal(pres.income.counts.received, 1);
    assert.equal(pres.income.counts.pending, 1);
});

test('investimento e reservado fora do caixa disponível (não usa saldo persistido)', () => {
    const data = emptyFinanceData({
        userAccounts: [
            checkingAccount('acct-1', { balance: 200, initialBalance: 200 }),
            {
                id: 'inv-1',
                name: 'CDB',
                type: 'investimento',
                balance: 50000,
                initialBalance: 50000
            },
            { id: 'pig-acct', name: 'Meta viagem', type: 'cofrinho', balance: 300, initialBalance: 300 }
        ]
    });
    const pres = build({}, data);
    const ids = pres.availableCash.byAccount.map((a) => a.accountId);
    assert.ok(ids.includes('acct-1'));
    const inv = pres.availableCash.byAccount.find((a) => a.accountId === 'inv-1');
    if (inv) {
        assert.notEqual(inv.amount, '50000.00');
    }
    assert.notEqual(pres.availableCash.total.amount, '50200.00');
});

test('fatura parcial: parcela com cashOut confirmado conta no mês; restante aberto', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1'), creditCard('card-1', { linkedAccountId: 'acct-1', closeDay: 1, dueDay: 10 })],
        userExpenses: [
            {
                id: 'exp-sub',
                amount: 120,
                date: '2026-11-05',
                isPaid: false,
                accountId: 'card-1',
                installmentCount: 1,
                category: 'Assinaturas',
                cashOutConfirmedPeriods: JSON.stringify(['2026-12-10'])
            }
        ]
    });
    const pres = build({}, data);
    assert.equal(parseFloat(pres.outflows.buckets.invoices.amount), 120);
});

test('paridade web×canônico no mesmo bundle (dashboard saidas-list)', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1'), creditCard('card-1', { linkedAccountId: 'acct-1' })],
        userGains: [
            { id: 'g1', amount: 6200, date: '2026-12-05', isPaid: true, category: 'Salário', accountId: 'acct-1' }
        ],
        userExpenses: [
            { id: 'e1', amount: 120.5, date: '2026-12-01', isPaid: true, accountId: 'acct-1', installmentCount: 1 },
            {
                id: 'e2',
                amount: 180,
                date: '2026-11-15',
                isPaid: false,
                accountId: 'card-1',
                installmentCount: 6,
                referenceOnly: true
            }
        ]
    });
    const { allZeroDelta, rows } = compareWebDashboardToCanonicalPresentation(data, {
        period: PERIOD,
        civilYear: YEAR,
        now: NOW
    });
    assert.equal(allZeroDelta, true, JSON.stringify(rows));
});

test('rateio pendente não altera total líquido até aceite', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1')],
        userExpenses: [
            {
                id: 'exp-x',
                amount: 80,
                date: '2026-12-04',
                isPaid: true,
                accountId: 'acct-1',
                installmentCount: 1
            }
        ],
        expenseSplitRequests: {
            outgoing: [
                {
                    id: 'split-p',
                    status: 'PENDING',
                    splitScope: 'FULL_EXPENSE',
                    sourceExpenseId: 'exp-x',
                    amount: 40
                }
            ],
            incoming: []
        }
    });
    const pres = build({}, data);
    assert.equal(pres.outflows.ledgerMainTotal.amount, '80.00');
});

test('v2: meta.version e soma statsBasis = received + pending', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1')],
        userGains: [
            { id: 'g1', amount: 100, date: '2026-12-05', isPaid: true, category: 'Salário', accountId: 'acct-1' },
            { id: 'g2', amount: 50, date: '2026-12-06', isPaid: false, category: 'Freela', accountId: 'acct-1' }
        ]
    });
    const pres = build({}, data);
    assert.equal(pres.meta.version, 2);
    const statsSum = pres.income.ledger.statsBasis.reduce((s, l) => s + parseFloat(l.amount), 0);
    const recvPending =
        parseFloat(pres.income.total.received) + parseFloat(pres.income.total.pending);
    assert.ok(Math.abs(statsSum - recvPending) <= 0.02);
});

test('v2: estorno na display não entra em statsBasis nem categorias', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1')],
        userGains: [
            { id: 'g1', amount: 100, date: '2026-12-05', isPaid: true, category: 'Salário', accountId: 'acct-1' },
            {
                id: 'g2',
                amount: 40,
                date: '2026-12-06',
                isPaid: true,
                category: 'Reembolsos',
                relatedExpenseId: 'exp-a',
                description: 'Estorno parcial almoço',
                accountId: 'acct-1'
            }
        ]
    });
    const pres = build({}, data);
    assert.equal(pres.income.ledger.statsBasis.length, 1);
    assert.ok(pres.income.ledger.display.every((l) => l.kind !== 'income' || l.countsAsIncome));
    assert.equal(pres.income.categories.slices.reduce((s, c) => s + parseFloat(c.amount), 0), 100);
});

test('v2: bucket paid + pending = amount; linhas ledgerMain = ledgerMainTotal', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1')],
        userExpenses: [
            {
                id: 'exp-paid',
                amount: 60,
                date: '2026-12-02',
                isPaid: true,
                accountId: 'acct-1',
                isFixed: true
            },
            {
                id: 'exp-pend',
                amount: 40,
                date: '2026-12-03',
                isPaid: false,
                accountId: 'acct-1',
                isFixed: true
            }
        ]
    });
    const pres = build({}, data);
    const b = pres.outflows.buckets.fixed;
    const paidPending =
        parseFloat(b.paid.amount) + parseFloat(b.pending.amount) + parseFloat(b.partial.amount);
    assert.ok(Math.abs(paidPending - parseFloat(b.amount)) <= 0.02);
    assert.equal(b.paid.count, 1);
    assert.equal(b.pending.count, 1);
    const checks = buildFinanceCanonicalPresentationReferenceChecks(data, {
        period: PERIOD,
        civilYear: YEAR,
        now: NOW
    });
    assert.equal(checks.checks.ledgerMainLinesSumEqualsLedgerMainTotal, true);
});

test('v2: rateio aceito expõe gross e net na linha', () => {
    const data = emptyFinanceData({
        userAccounts: [checkingAccount('acct-1')],
        userExpenses: [
            {
                id: 'exp-split',
                amount: 100,
                date: '2026-12-04',
                isPaid: true,
                accountId: 'acct-1',
                installmentCount: 1
            }
        ],
        expenseSplitRequests: {
            outgoing: [
                {
                    id: 'split-1',
                    status: 'ACCEPTED',
                    splitScope: 'FULL_EXPENSE',
                    sourceExpenseId: 'exp-split',
                    amount: 40
                }
            ],
            incoming: []
        }
    });
    const pres = build({}, data);
    const line = pres.outflows.ledgerMain.lines.find((l) => l.id === 'exp-split');
    assert.ok(line);
    assert.ok(line.sharing);
    assert.equal(line.sharing.grossAmount, '100.00');
    assert.equal(line.sharing.netAmount, '60.00');
});