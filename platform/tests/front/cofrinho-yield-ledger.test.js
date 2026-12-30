import assert from 'node:assert/strict';
import test from 'node:test';

import { filterCofrinhoLedgerRows } from '../../../front/src/frentes/dinheiro/domain/cofrinhoLedgerFilters.ts';
import { buildCofrinhoYieldLedgerRows } from '../../../front/src/frentes/dinheiro/domain/cofrinhoYieldLedger.ts';

const buckets = [
    { id: 'trip', name: '1 Trip Internacional' },
    { id: 'longo', name: 'Longo prazo' }
];
const accounts = [
    { id: 'mp', name: 'Mercado Pago', type: 'conta_corrente' },
    { id: 'itau', name: 'Itaú', type: 'conta_corrente' },
    { id: 'picpay', name: 'PicPay', type: 'conta_corrente' }
];
const balances = [
    {
        id: 's-trip',
        bucketId: 'trip',
        accountId: 'mp',
        referenceMonth: '2026-11-01',
        principalAmount: 11220.88,
        balanceWithYield: 11841
    },
    {
        id: 's-longo-itau',
        bucketId: 'longo',
        accountId: 'itau',
        referenceMonth: '2026-11-01',
        principalAmount: 4943,
        balanceWithYield: 5411.68
    },
    {
        id: 's-longo-mp',
        bucketId: 'longo',
        accountId: 'mp',
        referenceMonth: '2026-11-01',
        principalAmount: 5882,
        balanceWithYield: 6152
    }
];

test('rendimento do extrato fica vinculado à conta do snapshot', () => {
    const rows = buildCofrinhoYieldLedgerRows(balances, buckets, { kind: 'all-years' }, accounts);
    assert.equal(rows.length, 3);
    assert.deepEqual(
        rows
            .map((row) => ({
                bucket: row.bucketName,
                account: row.accountLabel,
                amount: row.amount
            }))
            .sort((a, b) => a.bucket.localeCompare(b.bucket) || a.account.localeCompare(b.account)),
        [
            { bucket: '1 Trip Internacional', account: 'Mercado Pago', amount: 620.12 },
            { bucket: 'Longo prazo', account: 'Itaú', amount: 468.68 },
            { bucket: 'Longo prazo', account: 'Mercado Pago', amount: 270 }
        ]
    );
});

test('filtro por conta esconde rendimento de outra conta', () => {
    const rows = buildCofrinhoYieldLedgerRows(balances, buckets, { kind: 'all-years' }, accounts);
    const picpay = filterCofrinhoLedgerRows(rows, {
        periodKind: 'all-years',
        year: 2026,
        monthIndex: 11,
        accountId: 'picpay',
        bucketId: ''
    });
    assert.equal(picpay.length, 0);

    const mercadoPago = filterCofrinhoLedgerRows(rows, {
        periodKind: 'all-years',
        year: 2026,
        monthIndex: 11,
        accountId: 'mp',
        bucketId: ''
    });
    assert.equal(mercadoPago.length, 2);
    assert.ok(mercadoPago.every((row) => row.accountId === 'mp'));
});
