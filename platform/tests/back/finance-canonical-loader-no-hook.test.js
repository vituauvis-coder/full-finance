import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyFinanceData, checkingAccount } from '../motor/dinheiro/finance-canonical-presentation.fixtures.js';

test('loader: importa dist sem hook TypeScript nem strip-types', async () => {
    const nodeOptions = process.env.NODE_OPTIONS ?? '';
    assert.equal(nodeOptions.includes('front-ts-resolve-hook'), false);
    assert.equal(nodeOptions.includes('--experimental-strip-types'), false);
    const { buildFinanceCanonicalPresentationFromBundle, financeCanonicalPresentationVersion } = await import(
        '../../../back/finance-canonical-loader.js'
    );
    assert.equal(await financeCanonicalPresentationVersion(), 2);
    const data = emptyFinanceData({ userAccounts: [checkingAccount('a1')] });
    const pres = await buildFinanceCanonicalPresentationFromBundle(data, {
        period: 'month-12',
        civilYear: 2026,
        now: new Date(2026, 11, 20)
    });
    assert.equal(pres.meta.version, 2);
    assert.equal(pres.meta.civilMonth, 12);
});