import assert from 'node:assert/strict';
import test from 'node:test';

import { buildPiggyHistoryEntries } from '../../../front/src/frentes/viagens/components/orcamento/piggyHistoryEntries.ts';

test('histórico mistura aportes e retiradas pela data, com retirada no mesmo dia primeiro', () => {
    const entries = buildPiggyHistoryEntries(
        [
            { id: 'a1', amount: 50, recordedOn: '2026-11-24', authorName: 'VA' },
            { id: 'a2', amount: 45, recordedOn: '2026-09-15', authorName: 'MS' }
        ],
        [
            {
                id: 'r1',
                amount: 7668.36,
                description: 'Passagens China',
                source: 'finance',
                date: '2026-12-25',
                author: null
            },
            {
                id: 'r2',
                amount: 1988.88,
                description: 'Taxa iberia',
                source: 'finance',
                date: '2026-11-18',
                author: null
            }
        ]
    );

    assert.deepEqual(
        entries.map((entry) => [entry.kind, entry.date, entry.kind === 'retirada' ? entry.description : entry.amount]),
        [
            ['retirada', '2026-12-25', 'Passagens China'],
            ['aporte', '2026-11-24', 50],
            ['retirada', '2026-11-18', 'Taxa iberia'],
            ['aporte', '2026-09-15', 45]
        ]
    );
});
