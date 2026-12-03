import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestPluggyAccountLinks } from '../../../../motor/dinheiro/pluggy-account-match.js';

test('suggestPluggyAccountLinks casa por nome', () => {
    const locals = [{ id: 'l1', name: 'Nubank' }];
    const pluggy = [{ id: 'p1', name: 'NU PAGAMENTOS - Conta' }];
    const s = suggestPluggyAccountLinks(locals, pluggy);
    assert.equal(s[0].localAccountId, 'l1');
});

test('suggestPluggyAccountLinks — MP casa com Mercado Pago', () => {
    const locals = [{ id: 'l1', name: 'MP' }];
    const pluggy = [{ id: 'p1', name: 'Mercado Pago', type: 'BANK' }];
    const s = suggestPluggyAccountLinks(locals, pluggy);
    assert.equal(s[0].localAccountId, 'l1');
    assert.ok(s[0].score >= 35);
});