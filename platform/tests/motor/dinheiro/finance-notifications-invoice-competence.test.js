import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    buildFinanceInvoicesReadPresentation,
    buildFinanceNotificationsReadPresentation,
    buildParcelDueAlertsFromInvoicesInHorizon
} from '../../../../platform/dist/finance-canonical/index.mjs';

const USER = '11111111-1111-1111-1111-111111111111';

function bank(id = 'bank-1') {
    return {
        id,
        name: 'Banco',
        type: 'conta_corrente',
        balance: 5000,
        isPrimaryCash: true
    };
}

function card(id = 'cc-1', billing = { closeDay: 3, dueDay: 10 }) {
    return {
        id,
        name: 'Visa',
        type: 'cartao_credito',
        linkedAccountId: 'bank-1',
        limit: 5000,
        closeDay: billing.closeDay,
        dueDay: billing.dueDay
    };
}

function base(overrides = {}) {
    return {
        userProfile: { id: USER, currency: 'BRL', financePreferences: {} },
        userAccounts: [bank(), card()],
        userExpenses: [],
        userGains: [],
        cofrinhoBuckets: [{ id: 'b' }],
        expenseSplitRequests: { incoming: [], outgoing: [] },
        userNotifications: [],
        ...overrides
    };
}

const NOW_LATE_DEC = new Date('2026-12-28T15:00:00.000Z');

test('fatura: dez quitado e jan pendente — alerta só com valor da competência jan', () => {
    const data = base({
        userExpenses: [
            {
                id: 'dec-paid',
                amount: 80,
                date: '2026-11-12',
                accountId: 'cc-1',
                installmentCount: 1,
                isPaid: false,
                cashOutConfirmedPeriods: JSON.stringify(['2026-12-10'])
            },
            {
                id: 'jan-open',
                amount: 200,
                date: '2026-12-18',
                accountId: 'cc-1',
                installmentCount: 1,
                isPaid: false
            }
        ]
    });
    const dec = buildFinanceInvoicesReadPresentation(data, {
        period: 'month-12',
        civilYear: 2026,
        now: NOW_LATE_DEC
    });
    const jan = buildFinanceInvoicesReadPresentation(data, {
        period: 'month-1',
        civilYear: 2027,
        now: NOW_LATE_DEC
    });
    assert.equal(dec.bundles[0]?.invoiceStatus, 'paid');
    assert.equal(jan.bundles[0]?.invoiceStatus, 'pending');
    assert.equal(jan.bundles[0]?.dates.due, '2027-01-10');

    const built = buildFinanceNotificationsReadPresentation(data, {
        now: NOW_LATE_DEC,
        horizonDays: 14
    });
    const alerts = built.sections.derivedAlerts.filter((d) => d.kind === 'invoice_due');
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].createdAt, '2027-01-10');
    assert.match(alerts[0].body, /200/);
    assert.doesNotMatch(alerts[0].body, /\b80\b/);
});

test('fatura: antecipada quitada no horizonte não gera invoice_due', () => {
    const data = base({
        userExpenses: [
            {
                id: 'jan-early',
                amount: 150,
                date: '2026-12-20',
                accountId: 'cc-1',
                installmentCount: 1,
                isPaid: false,
                cashOutConfirmedPeriods: JSON.stringify(['2027-01-10'])
            }
        ]
    });
    const jan = buildFinanceInvoicesReadPresentation(data, {
        period: 'month-1',
        civilYear: 2027,
        now: NOW_LATE_DEC
    });
    assert.equal(jan.bundles[0]?.invoiceStatus, 'paid');

    const built = buildFinanceNotificationsReadPresentation(data, {
        now: NOW_LATE_DEC,
        horizonDays: 14
    });
    assert.equal(
        built.sections.derivedAlerts.filter((d) => d.kind === 'invoice_due').length,
        0
    );
});

test('fatura: fechamento e vencimento em meses distintos usa dates.due 5.4', () => {
    const data = base({
        userAccounts: [bank(), card('cc-1', { closeDay: 25, dueDay: 5 })],
        userExpenses: [
            {
                id: 'cross',
                amount: 90,
                date: '2026-12-26',
                accountId: 'cc-1',
                installmentCount: 1,
                isPaid: false
            }
        ]
    });
    const jan = buildFinanceInvoicesReadPresentation(data, {
        period: 'month-1',
        civilYear: 2027,
        now: NOW_LATE_DEC
    });
    assert.equal(jan.bundles[0]?.dates.due, '2027-01-05');

    const built = buildFinanceNotificationsReadPresentation(data, {
        now: NOW_LATE_DEC,
        horizonDays: 14
    });
    const alert = built.sections.derivedAlerts.find((d) => d.kind === 'invoice_due');
    assert.ok(alert);
    assert.equal(alert.createdAt, '2027-01-05');
    assert.match(alert.body, /90/);
});

test('parcela: competência jan no horizonte (virada de ano)', () => {
    const data = base({
        userAccounts: [bank(), card('cc-1', { closeDay: 8, dueDay: 15 })],
        userExpenses: [
            {
                id: 'inst-6',
                amount: 600,
                date: '2026-10-12',
                accountId: 'cc-1',
                installmentCount: 6,
                isPaid: false,
                description: 'Eletrônicos'
            }
        ]
    });
    const nowEarlyJan = new Date('2027-01-02T15:00:00.000Z');
    const rawParcels = buildParcelDueAlertsFromInvoicesInHorizon(data, nowEarlyJan, 14);
    const janParcel = rawParcels.find(
        (p) => p.kind === 'installment_due' && p.createdAt === '2027-01-15'
    );
    assert.ok(janParcel, 'parcela jan/2027 via competência jan no horizonte');

    const built = buildFinanceNotificationsReadPresentation(data, {
        now: nowEarlyJan,
        horizonDays: 14
    });
    const invoice = built.sections.derivedAlerts.find((d) => d.kind === 'invoice_due');
    assert.equal(invoice?.createdAt, '2027-01-15');
    assert.equal(
        built.sections.derivedAlerts.filter((d) => d.kind === 'installment_due').length,
        0,
        'parcela suprimida quando invoice_due no mesmo vencimento'
    );
});