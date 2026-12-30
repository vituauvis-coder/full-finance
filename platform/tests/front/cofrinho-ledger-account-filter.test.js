import assert from 'node:assert/strict';
import test from 'node:test';

import { cofrinhoLedgerFilterAccounts } from '../../../front/src/frentes/dinheiro/domain/cofrinhoPaymentAccounts.ts';
import { buildMovementListAccountFilterOptions } from '../../../front/src/lib/movementListAccountFilter.ts';

const accounts = [
    { id: 'mp', name: 'Mercado Pago', type: 'conta_corrente' },
    { id: 'picpay', name: 'PicPay', type: 'conta_corrente' },
    { id: 'picpay-card', name: 'PicPay', type: 'cartao_credito' },
    { id: 'inter-card', name: 'Inter', type: 'cartao_credito' },
    { id: 'itau', name: 'Itaú', type: 'conta_corrente' },
    { id: 'itau-card', name: 'Itaú', type: 'cartao_credito' }
];

test('filtro de conta dos cofrinhos não lista cartão de crédito', () => {
    const options = buildMovementListAccountFilterOptions(cofrinhoLedgerFilterAccounts(accounts));
    assert.deepEqual(
        options.map((o) => o.label),
        ['Itaú', 'Mercado Pago', 'PicPay']
    );
    assert.equal(
        options.some((o) => /crédito|credito/i.test(o.label)),
        false
    );
});
