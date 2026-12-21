import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildFinanceNotificationsReadPresentation } from '../../../../platform/dist/finance-canonical/index.mjs';

const USER = '11111111-1111-1111-1111-111111111111';

test('gate: gastos elevados desligados por padrão', () => {
    const data = {
        userProfile: { id: USER, currency: 'BRL', financePreferences: {} },
        userAccounts: [],
        userExpenses: Array.from({ length: 40 }, (_, i) => ({
            id: `e${i}`,
            amount: 200,
            date: '2026-12-10',
            category: 'Mercado',
            accountId: 'a1'
        })),
        userGains: [],
        cofrinhoBuckets: [{ id: 'b' }],
        expenseSplitRequests: { incoming: [], outgoing: [] },
        userNotifications: []
    };
    const built = buildFinanceNotificationsReadPresentation(data, {
        now: new Date('2026-12-15T12:00:00.000Z')
    });
    assert.equal(built.meta.legacySpendingAlerts, 'disabled');
    assert.ok(!built.sections.derivedAlerts.some((d) => d.kind === 'spending_alert'));
});

test('gate: dedup persistida split_request vs action bundle', () => {
    const data = {
        userProfile: { id: USER, currency: 'BRL' },
        userAccounts: [],
        userExpenses: [],
        userGains: [],
        cofrinhoBuckets: [{ id: 'b' }],
        userNotifications: [
            {
                id: 'legacy-n',
                userId: USER,
                kind: 'split_request',
                title: 'Legado',
                detail: 'dup',
                readAt: null
            }
        ],
        expenseSplitRequests: {
            incoming: [
                {
                    id: 's1',
                    status: 'PENDING',
                    amount: 10,
                    requester: { name: 'A' },
                    createdAt: '2026-12-01'
                }
            ],
            outgoing: []
        }
    };
    const built = buildFinanceNotificationsReadPresentation(data, {
        now: new Date('2026-12-15T12:00:00.000Z')
    });
    assert.equal(built.sections.persisted.length, 0);
    assert.equal(built.sections.actionRequired.length, 1);
    assert.equal(built.bandejaEligibleCount, built.bellCount);
});

test('gate: estorno não entra em upcoming como renda', () => {
    const data = {
        userProfile: { id: USER, currency: 'BRL', financePreferences: {} },
        userAccounts: [{ id: 'a1', type: 'conta_corrente', name: 'CC' }],
        userExpenses: [],
        userGains: [
            {
                id: 'g-est',
                amount: 50,
                date: '2026-12-20',
                accountId: 'a1',
                isPaid: false,
                category: 'Reembolsos',
                description: 'Estorno parcial ref jantar',
                relatedExpenseId: 'exp-1'
            },
            {
                id: 'g2',
                amount: 100,
                date: '2026-12-20',
                accountId: 'a1',
                isPaid: false,
                category: 'Salário',
                description: 'Salário'
            }
        ],
        cofrinhoBuckets: [{ id: 'b' }],
        expenseSplitRequests: { incoming: [], outgoing: [] },
        userNotifications: []
    };
    const built = buildFinanceNotificationsReadPresentation(data, {
        now: new Date('2026-12-15T12:00:00.000Z'),
        includeUpcoming: true
    });
    const ids = built.sections.upcomingCommitments.map((c) => c.id);
    assert.ok(!ids.some((id) => id.includes('g-est')));
    assert.ok(ids.some((id) => id.includes('g2')));
});

test('gate: ids estáveis entre duas montagens', () => {
    const data = {
        userProfile: { id: USER, currency: 'BRL' },
        userAccounts: [],
        userExpenses: [],
        userGains: [],
        cofrinhoBuckets: [],
        expenseSplitRequests: {
            incoming: [{ id: 'sx', status: 'PENDING', amount: 1, createdAt: '2026-12-01' }],
            outgoing: []
        },
        userNotifications: [
            {
                id: 'pn',
                userId: USER,
                kind: 'split_payer_confirmed',
                title: 'T',
                detail: 'D',
                readAt: null
            }
        ]
    };
    const opts = { now: new Date('2026-12-15T12:00:00.000Z') };
    const a = buildFinanceNotificationsReadPresentation(data, opts);
    const b = buildFinanceNotificationsReadPresentation(data, opts);
    const idsA = [
        ...a.sections.persisted,
        ...a.sections.derivedAlerts,
        ...a.sections.actionRequired
    ].map((x) => x.id);
    const idsB = [
        ...b.sections.persisted,
        ...b.sections.derivedAlerts,
        ...b.sections.actionRequired
    ].map((x) => x.id);
    assert.deepEqual(idsA.sort(), idsB.sort());
});

test('gate: unreadPersistedCount não soma derivados', () => {
    const data = {
        userProfile: { id: USER, currency: 'BRL' },
        userAccounts: [],
        userExpenses: [],
        userGains: [],
        cofrinhoBuckets: [],
        expenseSplitRequests: {
            incoming: [{ id: 'sx', status: 'PENDING', amount: 1, createdAt: '2026-12-01' }],
            outgoing: []
        },
        userNotifications: [
            {
                id: 'pn',
                userId: USER,
                kind: 'split_payer_confirmed',
                title: 'T',
                detail: 'D',
                readAt: null
            }
        ]
    };
    const built = buildFinanceNotificationsReadPresentation(data, {
        now: new Date('2026-12-15T12:00:00.000Z')
    });
    assert.equal(built.unreadPersistedCount, 1);
    assert.ok(built.bellCount > built.unreadPersistedCount);
});