import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    buildFinanceNotificationsReadPresentation,
    civilDateKeyFromInstant
} from '../../../../platform/dist/finance-canonical/index.mjs';

const USER = '11111111-1111-1111-1111-111111111111';

test('civil Recife: 23:30 UTC 20/dez → createdAt cash-out 20/dez (não 21)', () => {
    const instant = new Date('2026-12-21T02:30:00.000Z');
    assert.equal(civilDateKeyFromInstant(instant), '2026-12-20');
    const data = {
        userProfile: { id: USER, currency: 'BRL', financePreferences: { manualCashOut: { enabled: true } } },
        userAccounts: [{ id: 'a1', name: 'CC', type: 'conta_corrente', isPrimaryCash: true }],
        userExpenses: [
            {
                id: 'e-cash',
                amount: 100,
                date: '2026-12-05',
                accountId: 'a1',
                isPaid: false,
                isFixed: true,
                recurringMonthly: true,
                category: 'Fixo'
            }
        ],
        userGains: [],
        cofrinhoBuckets: [{ id: 'b' }],
        expenseSplitRequests: { incoming: [], outgoing: [] },
        userNotifications: []
    };
    const built = buildFinanceNotificationsReadPresentation(data, { now: instant });
    const cash = built.sections.actionRequired.find((x) => x.kind === 'cash_out_confirm');
    assert.ok(cash, 'esperado cash_out_confirm para mensal com manualCashOut');
    assert.equal(cash.createdAt, '2026-12-20');
});

test('homolog: muitas persistidas unread + action sem splits históricos', () => {
    const persisted = Array.from({ length: 26 }, (_, i) => ({
        id: `p-${i}`,
        userId: USER,
        kind: i % 5 === 0 ? 'split_payer_confirmed' : 'split_status',
        title: `T${i}`,
        detail: `D${i}`,
        readAt: i === 3 ? '2026-12-01' : null
    }));
    const incomingHist = Array.from({ length: 24 }, (_, i) => ({
        id: `h-${i}`,
        status: i % 2 === 0 ? 'ACCEPTED' : 'DECLINED',
        amount: 10,
        createdAt: '2026-06-01'
    }));
    const data = {
        userProfile: { id: USER, currency: 'BRL' },
        userAccounts: [{ id: 'a1', type: 'conta_corrente', name: 'C' }],
        userExpenses: [],
        userGains: [],
        cofrinhoBuckets: [{ id: 'b' }],
        userNotifications: persisted,
        expenseSplitRequests: { incoming: incomingHist, outgoing: [] }
    };
    const built = buildFinanceNotificationsReadPresentation(data, {
        now: new Date('2026-12-20T23:00:00.000Z')
    });
    assert.equal(built.unreadPersistedCount, 25);
    assert.ok(!built.sections.derivedAlerts.some((d) => d.kind.startsWith('split_accepted')));
    assert.ok(!built.sections.derivedAlerts.some((d) => d.kind.startsWith('split_declined')));
    assert.equal(built.bellCount, built.bandejaEligibleCount);
    const eligible =
        built.sections.persisted.filter((p) => p.readState !== 'read').length +
        built.sections.derivedAlerts.length +
        built.sections.actionRequired.length;
    assert.equal(built.bellCount, eligible);
});