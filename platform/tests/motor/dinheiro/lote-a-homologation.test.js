import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    classifyFormalRecurrenceSeries,
    findShadowInstallmentContract,
    planFormalSeriesMonthsToMaterialize,
    resolveShadowInstallmentContract
} from '../../../../motor/dinheiro/formal-recurrence-series-maintenance.js';
import { buildFinanceStatementLedgerPresentation } from '../../../../platform/finance-canonical/src/frentes/statement/financeStatementLedgerPresentation.ts';
import { roundMoneyHalfUp } from '../../../../platform/finance-canonical/src/frentes/presentation/canonicalMoney.ts';

const ACC = 'a1';
const GID = 'g1';

function peer(m, y = 2026, amt = 50) {
    return {
        id: `p-${y}-${m}`,
        accountId: ACC,
        description: 'Serviço A',
        amount: amt,
        date: `${y}-${String(m).padStart(2, '0')}-01`,
        installmentCount: 1,
        recurringMonthly: false,
        recurrenceGroupId: GID
    };
}

test('A — série sem sombra só preenche lacunas até último mês materializado', () => {
    const peers = [peer(1), peer(3)];
    const plan = planFormalSeriesMonthsToMaterialize(peers, peers, new Date(2027, 0, 1));
    assert.ok(plan.some((p) => p.monthIndex === 1));
    assert.ok(!plan.some((p) => p.year === 2027));
});

test('A — recorrência infinita não passa por manutenção formal', () => {
    const peers = [
        { ...peer(1), recurringMonthly: true },
        { ...peer(2), recurringMonthly: true }
    ];
    assert.equal(classifyFormalRecurrenceSeries(peers, peers).kind, 'infinite_recurring_flag_on_formal_group');
});

test('B — parcela mensal igual e prazos distintos: ambiguidade sem escolha arbitrária', () => {
    const peers = [peer(1, 2026, 50), peer(2, 2026, 50)];
    const all = [
        ...peers,
        {
            id: 's12',
            accountId: ACC,
            description: 'Serviço A',
            amount: 600,
            installmentCount: 12,
            recurrenceGroupId: null
        },
        {
            id: 's24',
            accountId: ACC,
            description: 'Serviço A',
            amount: 1200,
            installmentCount: 24,
            recurrenceGroupId: null
        }
    ];
    assert.equal(findShadowInstallmentContract(all, peers), null);
    const resolved = resolveShadowInstallmentContract(all, peers);
    assert.equal(resolved.status, 'ambiguous');
    const klass = classifyFormalRecurrenceSeries(peers, all);
    assert.equal(klass.kind, 'shadow_contract_ambiguous');
});

test('B — vínculo inequívoco quando span da série coincide com N do contrato', () => {
    const peers = Array.from({ length: 12 }, (_, i) => peer(i + 1, 2026, 50));
    const all = [
        ...peers,
        {
            id: 's12',
            accountId: ACC,
            description: 'Serviço A',
            amount: 600,
            installmentCount: 12,
            date: '2026-01-01',
            recurrenceGroupId: null
        },
        {
            id: 's24',
            accountId: ACC,
            description: 'Serviço A',
            amount: 1200,
            installmentCount: 24,
            date: '2026-01-01',
            recurrenceGroupId: null
        }
    ];
    assert.equal(findShadowInstallmentContract(all, peers)?.id, 's12');
});

test('C — saldo final dez = carry/jan dia 1 (antes de movimentos do dia)', () => {
    const now = new Date(2027, 0, 5, 12, 0, 0, 0);
    const data = {
        userProfile: { financeAnchorMonth: '2026-04-01', financePreferences: {} },
        userAccounts: [{ id: ACC, type: 'conta_corrente', name: 'CC', balance: 0, initialBalance: 0 }],
        userExpenses: [
            {
                id: 'e1',
                amount: 33.33,
                date: '2026-12-02',
                accountId: ACC,
                isPaid: true,
                cashOutConfirmedPeriods: '["2026-12"]'
            }
        ],
        userGains: [
            {
                id: 'g1',
                amount: 100.004,
                date: '2026-12-01',
                accountId: ACC,
                isPaid: true
            }
        ],
        expenseSplitRequests: { outgoing: [], incoming: [] }
    };
    const dec = buildFinanceStatementLedgerPresentation({
        data,
        civilYear: 2026,
        monthIndex: 11,
        scope: 'month',
        now,
        throughDay: 31
    });
    const jan = buildFinanceStatementLedgerPresentation({
        data,
        civilYear: 2027,
        monthIndex: 0,
        scope: 'month',
        now,
        throughDay: 5
    });
    const decEnd = parseFloat(dec.dayBalances[dec.dayBalances.length - 1].balanceEnd);
    const janCarry = parseFloat(jan.lines.find((l) => l.movementRef?.kind === 'carry').amount);
    const janDay1 = parseFloat(jan.dayBalances.find((d) => d.civilDate === '2027-01-01').balanceEnd);
    assert.equal(roundMoneyHalfUp(decEnd), roundMoneyHalfUp(janCarry));
    assert.equal(roundMoneyHalfUp(janCarry), roundMoneyHalfUp(janDay1));
});