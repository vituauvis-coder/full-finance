import assert from 'node:assert/strict';
import test from 'node:test';

import { expenseRecurrenceSeriesPeers } from '../../../motor/dinheiro/expense-recurrence-siblings.js';
import {
    expandExpenseDetailTableRows,
    expenseShowsInstallmentDetail
} from '../../../front/src/frentes/dinheiro/domain/expenseInstallmentTableRows.ts';

const bank = { id: 'bank1', type: 'conta_corrente', name: 'Itaú' };

test('PUC 24× em conta: detalhe lista todas as mensalidades', () => {
    const puc = {
        id: 'puc',
        accountId: 'bank1',
        date: '2025-07-07',
        amount: 6240,
        installmentCount: 24,
        description: 'PUC'
    };
    assert.equal(expenseShowsInstallmentDetail(puc, bank), true);
    const rows = expandExpenseDetailTableRows(puc, bank, null);
    assert.equal(rows.length, 24);
    assert.equal(rows[0].__instParcelIndex, 1);
    assert.equal(rows[23].__instParcelIndex, 24);
});

test('série mensal (1 lançamento por mês): detalhe junta os espelhos', () => {
    const gid = 'grp-puc';
    const peers = [
        {
            id: 'm1',
            recurrenceGroupId: gid,
            accountId: 'bank1',
            date: '2025-07-07',
            amount: 260,
            installmentCount: 1,
            description: 'PUC',
            isPaid: true
        },
        {
            id: 'm2',
            recurrenceGroupId: gid,
            accountId: 'bank1',
            date: '2025-08-07',
            amount: 260,
            installmentCount: 1,
            description: 'PUC',
            isPaid: false
        },
        {
            id: 'm3',
            recurrenceGroupId: gid,
            accountId: 'bank1',
            date: '2025-09-07',
            amount: 260,
            installmentCount: 1,
            description: 'PUC',
            isPaid: false
        }
    ];
    assert.deepEqual(expenseRecurrenceSeriesPeers(peers[1], peers).map((p) => p.id), ['m1', 'm2', 'm3']);
    const rows = expandExpenseDetailTableRows(peers[1], bank, null, new Date(), peers);
    assert.equal(rows.length, 3);
    assert.equal(rows[0].__instParcelPaid, true);
    assert.equal(rows[1].__instParcelPaid, false);
});

test('série mensal: mês confirmado no caixa conta como pago', () => {
    const gid = 'loan-grp';
    const peers = [
        {
            id: 'a',
            recurrenceGroupId: gid,
            accountId: 'bank1',
            date: '2026-01-01',
            amount: 1175,
            installmentCount: 1,
            isPaid: false,
            cashOutConfirmedPeriods: JSON.stringify(['2026-01-01'])
        },
        {
            id: 'b',
            recurrenceGroupId: gid,
            accountId: 'bank1',
            date: '2026-02-01',
            amount: 1175,
            installmentCount: 1,
            isPaid: false
        }
    ];
    const rows = expandExpenseDetailTableRows(peers[0], bank, null, new Date(), peers);
    assert.equal(rows[0].__instParcelPaid, true);
    assert.equal(rows[1].__instParcelPaid, false);
});