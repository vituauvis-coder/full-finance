import assert from 'node:assert/strict';
import { test } from 'node:test';

const uid = 'user-synth';
const gid = 'series-12';

function rowTemplate(month) {
    return {
        accountId: 'acc',
        category: 'Casa',
        subcategory: null,
        amount: 100,
        description: 'Parcela finita',
        isCofrinho: false,
        isFixed: false,
        date: new Date(2026, month - 1, 1, 12, 0, 0, 0)
    };
}

test('B/C — após dez/2026 manutenção não insere jan/2027 em série 12×', async () => {
    process.env.DATABASE_URL =
        process.env.DATABASE_URL || 'postgresql://test:test@127.0.0.1:5432/test_stub';
    const { ensureFormalRecurrenceSeriesThroughCurrentMonth, repairUserExpenseSeries } =
        await import('../../../back/repair-expense-series.js');

    const store = [];
    for (let m = 1; m <= 12; m++) {
        store.push({
            ...rowTemplate(m),
            id: `m${m}`,
            installmentCount: 1,
            recurringMonthly: false,
            recurrenceGroupId: gid,
            cashOutConfirmedPeriods: null
        });
    }
    store.push({
        id: 'shadow',
        accountId: 'acc',
        description: 'Parcela finita',
        amount: 1200,
        installmentCount: 12,
        recurringMonthly: false,
        recurrenceGroupId: null,
        date: new Date(2026, 0, 1, 12, 0, 0, 0),
        cashOutConfirmedPeriods: null
    });

    let insertCount = 0;
    const queryFn = async (sql, params) => {
        const s = String(sql);
        if (s.includes('FROM expenses') && s.includes('WHERE user_id')) {
            return { rows: store.map((r) => ({ ...r })), rowCount: store.length };
        }
        if (s.startsWith('INSERT INTO expenses')) {
            insertCount += 1;
            store.push({
                id: `ins-${insertCount}`,
                accountId: params[2],
                category: params[3],
                subcategory: params[4],
                amount: params[5],
                description: params[6],
                date: params[7],
                installmentCount: 1,
                recurringMonthly: false,
                recurrenceGroupId: params[10],
                isCofrinho: false,
                isFixed: false
            });
            return { rows: [], rowCount: 1 };
        }
        if (s.includes('SELECT id FROM expenses')) {
            const d = params[2];
            const hit = store.some(
                (r) =>
                    String(r.recurrenceGroupId) === String(params[1]) &&
                    new Date(r.date).getUTCFullYear() === new Date(d).getUTCFullYear() &&
                    new Date(r.date).getUTCMonth() === new Date(d).getUTCMonth()
            );
            return { rows: hit ? [{ id: 'x' }] : [], rowCount: hit ? 1 : 0 };
        }
        if (s.startsWith('UPDATE')) return { rows: [], rowCount: 0 };
        return { rows: [], rowCount: 0 };
    };

    const now = new Date(2027, 0, 3, 12, 0, 0, 0);
    await ensureFormalRecurrenceSeriesThroughCurrentMonth(uid, queryFn, { now });
    assert.equal(insertCount, 0);
    await repairUserExpenseSeries(uid, queryFn, { now });
    assert.equal(insertCount, 0);
});