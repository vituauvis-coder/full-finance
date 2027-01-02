import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildFinanceStatementLedgerPresentation } from '../../../../platform/finance-canonical/src/frentes/statement/financeStatementLedgerPresentation.ts';
import { roundMoneyHalfUp } from '../../../../platform/finance-canonical/src/frentes/presentation/canonicalMoney.ts';
import { walletMonthFlowCarryBeforeCivilMonth } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/walletMonthFlowSaldo.ts';
import { computeWalletSaldoThroughCivilDay } from '../../../../platform/finance-canonical/src/frentes/dashboard/domain/walletSaldoByAccount.ts';

const accounts = [
    {
        id: 'a1',
        name: 'Conta',
        type: 'conta_corrente',
        balance: 0,
        initialBalance: 0,
        isPrimaryCash: true
    }
];

function dataWithSplit(overrides = {}) {
    return {
        userProfile: { id: 'u1', currency: 'BRL', financePreferences: {}, financeAnchorMonth: '2026-04-01' },
        userAccounts: accounts,
        userExpenses: [],
        userGains: [],
        expenseSplitRequests: {
            outgoing: [
                {
                    status: 'accepted',
                    scope: 'INSTALLMENT',
                    sourceExpenseId: 'rent',
                    amount: 200,
                    installmentIndex: 1
                }
            ],
            incoming: []
        },
        ...overrides
    };
}

test('G/H/I — linha carry ≡ saldo inicial do dia 1 (rateio no bundle)', () => {
    const now = new Date(2027, 0, 5, 12, 0, 0, 0);
    const data = dataWithSplit({
        userExpenses: [
            {
                id: 'rent',
                amount: 1000,
                date: '2026-12-10',
                accountId: 'a1',
                installmentCount: 1,
                cashOutConfirmedPeriods: '["2026-12"]'
            }
        ],
        userGains: [
            {
                id: 'g1',
                amount: 1200,
                date: '2026-12-05',
                accountId: 'a1',
                cashOutConfirmedPeriods: '["2026-12"]'
            }
        ]
    });
    const ledger = buildFinanceStatementLedgerPresentation({
        data,
        civilYear: 2027,
        monthIndex: 0,
        scope: 'month',
        now,
        throughDay: 5
    });
    const carryLine = ledger.lines.find((l) => l.movementRef?.kind === 'carry');
    assert.ok(carryLine);
    const carryNum = parseFloat(carryLine.amount);
    const day1 = ledger.dayBalances.find((d) => d.civilDate === '2027-01-01');
    assert.ok(day1);
    const balNum = parseFloat(day1.balanceEnd);
    assert.equal(carryNum, balNum);
    assert.equal(ledger.carry?.amount, carryLine.amount);

    const expectedCarry = roundMoneyHalfUp(
        walletMonthFlowCarryBeforeCivilMonth(data, 2027, 0, undefined, now)
    );
    assert.equal(parseFloat(carryLine.amount), expectedCarry);
});

test('J — carry e saldo usam arredondamento half-up consistente', () => {
    const now = new Date(2027, 0, 2, 12, 0, 0, 0);
    const data = dataWithSplit({
        userGains: [{ id: 'g1', amount: 100.005, date: '2026-12-01', accountId: 'a1', isPaid: true }],
        userExpenses: [{ id: 'e1', amount: 33.33, date: '2026-12-02', accountId: 'a1', isPaid: true }]
    });
    const carry = roundMoneyHalfUp(walletMonthFlowCarryBeforeCivilMonth(data, 2027, 0, undefined, now));
    const saldoDec = roundMoneyHalfUp(computeWalletSaldoThroughCivilDay(data, 2026, 11, 31, { now }));
    assert.equal(carry, saldoDec);
});