import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildFinanceNotificationsReadPresentation } from '../../../../platform/dist/finance-canonical/index.mjs';

const USER = '11111111-1111-1111-1111-111111111111';

function baseData(overrides = {}) {
    return {
        userProfile: { id: USER, name: 'Test', currency: 'BRL', financePreferences: {} },
        userAccounts: [
            {
                id: 'card1',
                name: 'Visa',
                type: 'cartao_credito',
                closeDay: 10,
                dueDay: 20,
                limit: 5000
            }
        ],
        userExpenses: [],
        userGains: [],
        cofrinhoBuckets: [{ id: 'b1', name: 'Meta' }],
        expenseSplitRequests: { incoming: [], outgoing: [] },
        userNotifications: [],
        ...overrides
    };
}

test('bellCount: unread persisted + action required + informational', () => {
    const data = baseData({
        userNotifications: [
            {
                id: 'n1',
                userId: USER,
                kind: 'split_payer_confirmed',
                title: 'Divisão',
                detail: 'Ok',
                readAt: null,
                createdAt: '2026-12-01'
            },
            {
                id: 'n2',
                userId: USER,
                kind: 'split_payer_confirmed',
                title: 'Lida',
                detail: 'x',
                readAt: '2026-12-02',
                createdAt: '2026-12-01'
            }
        ],
        expenseSplitRequests: {
            incoming: [
                {
                    id: 's1',
                    status: 'PENDING',
                    amount: 50,
                    requester: { name: 'Alex' },
                    sourceExpense: { description: 'Jantar' },
                    createdAt: '2026-12-10'
                }
            ],
            outgoing: []
        }
    });
    const built = buildFinanceNotificationsReadPresentation(data, {
        now: new Date('2026-12-15T15:00:00.000Z'),
        horizonDays: 14
    });
    assert.equal(built.unreadPersistedCount, 1);
    assert.equal(built.sections.actionRequired.length, 1);
    assert.ok(built.bellCount >= 2);
    assert.equal(built.sections.upcomingCommitments.length, 0);
});

test('dedup: um id estável por split pendente', () => {
    const data = baseData({
        expenseSplitRequests: {
            incoming: [
                {
                    id: 's-dup',
                    status: 'PENDING',
                    amount: 10,
                    requester: { name: 'A' },
                    createdAt: '2026-12-01'
                }
            ],
            outgoing: []
        }
    });
    const built = buildFinanceNotificationsReadPresentation(data, {
        now: new Date('2026-12-15T12:00:00.000Z')
    });
    const ids = built.sections.actionRequired.map((x) => x.id);
    assert.deepEqual(ids, ['action:split-incoming:s-dup']);
});

test('split accepted não gera actionRequired', () => {
    const data = baseData({
        expenseSplitRequests: {
            incoming: [
                {
                    id: 's-ok',
                    status: 'ACCEPTED',
                    amount: 10,
                    createdAt: '2026-12-01'
                }
            ],
            outgoing: []
        }
    });
    const built = buildFinanceNotificationsReadPresentation(data, {
        now: new Date('2026-12-15T12:00:00.000Z')
    });
    assert.equal(built.sections.actionRequired.length, 0);
    assert.equal(
        built.sections.derivedAlerts.filter((d) => String(d.kind).startsWith('split_')).length,
        0
    );
});

test('isolamento: notificação de outro userId não entra', () => {
    const data = baseData({
        userNotifications: [
            {
                id: 'nx',
                userId: 'other-user',
                kind: 'split_payer_confirmed',
                title: 'X',
                detail: 'y',
                readAt: null
            }
        ]
    });
    const built = buildFinanceNotificationsReadPresentation(data, {
        now: new Date('2026-12-15T12:00:00.000Z')
    });
    assert.equal(built.sections.persisted.length, 0);
});

test('fatura paga: sem alerta invoice_due', () => {
    const data = baseData({
        userExpenses: [],
        userAccounts: [
            {
                id: 'card1',
                name: 'Visa',
                type: 'cartao_credito',
                closeDay: 1,
                dueDay: 25
            }
        ]
    });
    const built = buildFinanceNotificationsReadPresentation(data, {
        now: new Date('2026-12-20T12:00:00.000Z'),
        horizonDays: 14
    });
    const invoices = built.sections.derivedAlerts.filter((d) => d.kind === 'invoice_due');
    assert.equal(invoices.length, 0);
});

test('virada de ano: horizonDays atravessa janeiro (civil Recife)', () => {
    const data = baseData({
        userGains: [
            {
                id: 'g1',
                amount: 100,
                date: '2027-01-05',
                accountId: 'a1',
                isPaid: false,
                description: 'Salário'
            }
        ],
        userAccounts: [{ id: 'a1', name: 'Conta', type: 'conta_corrente', isPrimaryCash: true }]
    });
    const built = buildFinanceNotificationsReadPresentation(data, {
        now: new Date('2026-12-28T12:00:00.000Z'),
        horizonDays: 14,
        includeUpcoming: true,
        upcomingLimit: 4
    });
    assert.ok(
        built.sections.upcomingCommitments.some((c) => c.id.includes('g1') && c.createdAt.startsWith('2027-01'))
    );
});

test('quitado: gain pago não entra em upcoming', () => {
    const data = baseData({
        userGains: [
            {
                id: 'g-paid',
                amount: 100,
                date: '2026-12-18',
                accountId: 'a1',
                isPaid: true,
                description: 'OK'
            }
        ],
        userAccounts: [{ id: 'a1', name: 'Conta', type: 'conta_corrente' }]
    });
    const built = buildFinanceNotificationsReadPresentation(data, {
        now: new Date('2026-12-15T12:00:00.000Z'),
        includeUpcoming: true
    });
    assert.equal(built.sections.upcomingCommitments.length, 0);
});

test('bellCount coerente com itens elegíveis', () => {
    const data = baseData({
        cofrinhoBuckets: [],
        userNotifications: [
            {
                id: 'n1',
                userId: USER,
                kind: 'split_payer_confirmed',
                readAt: null,
                title: 'T',
                detail: 'D'
            }
        ]
    });
    const built = buildFinanceNotificationsReadPresentation(data, {
        now: new Date('2026-12-15T12:00:00.000Z')
    });
    const manual =
        built.sections.persisted.filter((p) => p.readState !== 'read').length +
        built.sections.derivedAlerts.filter((p) => p.readState !== 'read').length +
        built.sections.actionRequired.filter((p) => p.readState !== 'read').length;
    assert.equal(built.bellCount, manual);
});