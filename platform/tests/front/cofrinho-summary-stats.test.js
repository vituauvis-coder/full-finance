import assert from 'node:assert/strict';
import test from 'node:test';

import {
    cofrinhoHeroSummary,
    cofrinhoShowsGrossContributedHint
} from '../../../front/src/frentes/dinheiro/domain/cofrinhoSummaryStats.ts';

const buckets = [{ id: 'trip', name: '1 Trip Internacional', kind: 'viagem', tripId: 'trip-1' }];
const accounts = [{ id: 'mp', name: 'Mercado Pago', type: 'conta_corrente' }];

test('total já aportado permanece depois de retirada', () => {
    const applications = [
        {
            id: 'app-1',
            bucketId: 'trip',
            referenceMonth: '2026-07-01',
            amount: 2830,
            accountId: 'mp'
        },
        {
            id: 'app-2',
            bucketId: 'trip',
            referenceMonth: '2026-11-01',
            amount: 800,
            accountId: 'mp'
        }
    ];
    const expenses = [
        {
            id: 'out-1',
            amount: 1988.88,
            category: 'Viagens',
            subcategory: '1 Trip Internacional',
            date: '2026-11-20',
            isPaid: true,
            paidFromCofrinho: true,
            tripId: 'trip-1',
            accountId: 'mp'
        }
    ];

    const summary = cofrinhoHeroSummary(buckets, applications, expenses, [], accounts, []);

    assert.equal(summary.totalGrossContributed, 3630);
    assert.equal(summary.totalContributed, 1641.12);
    assert.equal(cofrinhoShowsGrossContributedHint(summary), true);
});

test('sem retirada o total já aportado coincide com o saldo atual', () => {
    const applications = [
        {
            id: 'app-1',
            bucketId: 'trip',
            referenceMonth: '2026-07-01',
            amount: 1500,
            accountId: 'mp'
        }
    ];

    const summary = cofrinhoHeroSummary(buckets, applications, [], [], accounts, []);

    assert.equal(summary.totalGrossContributed, 1500);
    assert.equal(summary.totalContributed, 1500);
    assert.equal(cofrinhoShowsGrossContributedHint(summary), false);
});
