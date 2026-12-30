import assert from 'node:assert/strict';
import test from 'node:test';

import { planCofrinhoSnapshotTransfer } from '../../../front/src/frentes/dinheiro/domain/cofrinhoSnapshotTransfer.ts';

test('transfere o snapshot quando o destino ainda não tem saldo no mês', () => {
    assert.deepEqual(
        planCofrinhoSnapshotTransfer({ principalAmount: 5882, balanceWithYield: 6152 }),
        { action: 'reassign' }
    );
});

test('soma aportes e rendimento quando o destino já tem snapshot no mês', () => {
    assert.deepEqual(
        planCofrinhoSnapshotTransfer(
            { principalAmount: 5882, balanceWithYield: 6152 },
            { principalAmount: 100, balanceWithYield: 110 }
        ),
        { action: 'merge', principalAmount: 5982, balanceWithYield: 6262 }
    );
});
