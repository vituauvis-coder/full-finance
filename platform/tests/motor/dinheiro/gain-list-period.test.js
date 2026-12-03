import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildGainSeriesIndex,
    filterGainRowsForCivilYear,
    filterGainRowsForListPeriod,
    isProjectedGainRow
} from '../../../../motor/dinheiro/gain-list-period.js';

test('série recorrente de entrada projeta mês futuro sem linha persistida', () => {
    const gid = 'g-salary';
    const gains = [
        {
            id: 'g1',
            amount: 5000,
            description: 'Salário',
            category: 'Salário',
            accountId: 'acc1',
            recurrenceGroupId: gid,
            date: '2026-01-05',
            isPaid: true
        },
        {
            id: 'g1b',
            amount: 5000,
            description: 'Salário',
            category: 'Salário',
            accountId: 'acc1',
            recurrenceGroupId: gid,
            date: '2026-06-05',
            isPaid: true
        },
        {
            id: 'g2',
            amount: 5000,
            description: 'Salário',
            category: 'Salário',
            accountId: 'acc1',
            recurrenceGroupId: gid,
            date: '2026-12-05',
            isPaid: false
        }
    ];
    const jan2027Start = new Date(2027, 0, 1);
    const jan2027End = new Date(2027, 0, 31, 23, 59, 59, 999);
    const list = filterGainRowsForListPeriod(gains, jan2027Start, jan2027End);
    assert.equal(list.length, 1);
    assert.equal(isProjectedGainRow(list[0]), true);
    assert.equal(list[0].amount, 5000);
    assert.match(String(list[0].date), /^2027-01-05/);
});

test('não projeta dentro de meses já cobertos pela série gravada', () => {
    const gid = 'vr-caju';
    const gains = [];
    for (let m = 0; m <= 11; m += 1) {
        gains.push({
            id: `c-${m}`,
            amount: 700,
            description: 'Caju',
            category: 'VR',
            accountId: 'caju',
            recurrenceGroupId: gid,
            date: `2026-${String(m + 1).padStart(2, '0')}-02`,
            isPaid: true
        });
    }
    const decStart = new Date(2026, 11, 1);
    const decEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const list = filterGainRowsForListPeriod(gains, decStart, decEnd);
  assert.equal(list.length, 1);
    assert.equal(list[0].id, 'c-11');
});

test('não projeta se já existe linha no mês', () => {
    const gid = 'g-x';
    const gains = [
        {
            id: 'g1',
            amount: 100,
            description: 'VR',
            category: 'VR',
            accountId: 'a',
            recurrenceGroupId: gid,
            date: '2026-11-10'
        },
        {
            id: 'g2',
            amount: 100,
            description: 'VR',
            category: 'VR',
            accountId: 'a',
            recurrenceGroupId: gid,
            date: '2026-12-10'
        }
    ];
    const decStart = new Date(2026, 11, 1);
    const decEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const list = filterGainRowsForListPeriod(gains, decStart, decEnd);
    assert.equal(list.length, 1);
    assert.equal(list[0].id, 'g2');
});

test('estorno empréstimo na folha não projeta após último mês gravado', () => {
    const gid = 'loan-est';
    const gains = [
        {
            id: 'g1',
            amount: 587.5,
            description: 'Estorno empréstimo',
            category: 'Salário',
            accountId: 'itau',
            recurrenceGroupId: gid,
            date: '2026-11-07',
            isPaid: true
        },
        {
            id: 'g2',
            amount: 587.5,
            description: 'Estorno empréstimo',
            category: 'Salário',
            accountId: 'itau',
            recurrenceGroupId: gid,
            date: '2026-12-07',
            isPaid: false
        }
    ];
    const jan2027Start = new Date(2027, 0, 1);
    const jan2027End = new Date(2027, 0, 31, 23, 59, 59, 999);
    const list = filterGainRowsForListPeriod(gains, jan2027Start, jan2027End);
    assert.equal(list.length, 0);
});

test('lançamento avulso «Junho» em dez não projeta para 2027', () => {
    const gains = [
        {
            id: 'sj',
            amount: 2174,
            description: 'Junho',
            category: 'Salário',
            accountId: 'itau',
            recurrenceGroupId: 'once-jun',
            date: '2026-12-15'
        }
    ];
    const jan2027Start = new Date(2027, 0, 1);
    const jan2027End = new Date(2027, 0, 31, 23, 59, 59, 999);
    assert.equal(filterGainRowsForListPeriod(gains, jan2027Start, jan2027End).length, 0);
});

test('dois recurrenceGroupId iguais (Caju) viram uma projeção no mês', () => {
    const gains = [
        { id: 'c10', amount: 704, description: 'Caju', category: 'VR', accountId: 'caju', recurrenceGroupId: 'y1', date: '2026-10-02' },
        { id: 'c11', amount: 704, description: 'Caju', category: 'VR', accountId: 'caju', recurrenceGroupId: 'y1', date: '2026-11-02' },
        {
            id: 'old-12',
            amount: 704,
            description: 'Caju',
            category: 'VR',
            accountId: 'caju',
            recurrenceGroupId: 'year-2026',
            date: '2026-12-02'
        },
        {
            id: 'new-12',
            amount: 660,
            description: 'Caju',
            category: 'VR',
            accountId: 'caju',
            recurrenceGroupId: 'year-2027-prep',
            date: '2026-12-30'
        }
    ];
    const jan2027Start = new Date(2027, 0, 1);
    const jan2027End = new Date(2027, 0, 31, 23, 59, 59, 999);
    const list = filterGainRowsForListPeriod(gains, jan2027Start, jan2027End);
    assert.equal(list.length, 1);
    assert.equal(list[0].amount, 660);
    assert.match(String(list[0].date), /^2027-01-30/);
});

test('dez: Caju na Caju e na Itaú no mesmo mês ficam uma linha (recebido ganha)', () => {
    const gains = [
        {
            id: 'c-itau',
            amount: 704,
            description: 'Caju',
            category: 'VR',
            accountId: 'itau',
            date: '2026-12-02',
            isPaid: false
        },
        {
            id: 'c-caju',
            amount: 704,
            description: 'Caju',
            category: 'VR',
            accountId: 'caju',
            date: '2026-12-01',
            isPaid: true
        }
    ];
    const decStart = new Date(2026, 11, 1);
    const decEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const list = filterGainRowsForListPeriod(gains, decStart, decEnd);
    const caju = list.filter((g) => g.description === 'Caju');
    assert.equal(caju.length, 1);
    assert.equal(caju[0].id, 'c-caju');
});

test('dez: dois Caju gravados no mesmo mês viram uma linha na lista', () => {
    const gains = [
        {
            id: 'c1',
            amount: 704,
            description: 'Caju',
            category: 'VR',
            accountId: 'caju',
            recurrenceGroupId: 'a',
            date: '2026-12-02',
            isPaid: false
        },
        {
            id: 'c2',
            amount: 660,
            description: 'Caju',
            category: 'VR',
            accountId: 'caju',
            recurrenceGroupId: 'b',
            date: '2026-12-30',
            isPaid: false
        }
    ];
    const decStart = new Date(2026, 11, 1);
    const decEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const list = filterGainRowsForListPeriod(gains, decStart, decEnd);
    const caju = list.filter((g) => g.description === 'Caju');
    assert.equal(caju.length, 1);
    assert.equal(caju[0].amount, 660);
});

test('décimo terceiro (2 parcelas) não projeta para 2027', () => {
    const gains = [
        {
            id: 'd1',
            amount: 2700,
            description: '1 parcela',
            category: 'Décimo terceiro',
            accountId: 'itau',
            recurrenceGroupId: '13a',
            date: '2026-11-18'
        },
        {
            id: 'd2',
            amount: 2700,
            description: '2 parcela',
            category: 'Décimo terceiro',
            accountId: 'itau',
            recurrenceGroupId: '13a',
            date: '2026-12-18'
        }
    ];
    const jan2027Start = new Date(2027, 0, 1);
    const jan2027End = new Date(2027, 0, 31, 23, 59, 59, 999);
    const list = filterGainRowsForListPeriod(gains, jan2027Start, jan2027End);
    assert.equal(list.length, 0);
});

test('filterGainRowsForCivilYear projeta jan/2027 em uma passagem', () => {
    const gid = 'g-salary';
    const gains = [
        {
            id: 'g1',
            amount: 5000,
            description: 'Salário',
            category: 'Salário',
            accountId: 'acc1',
            recurrenceGroupId: gid,
            date: '2026-01-05',
            isPaid: true
        },
        {
            id: 'g2',
            amount: 5000,
            description: 'Salário',
            category: 'Salário',
            accountId: 'acc1',
            recurrenceGroupId: gid,
            date: '2026-06-05',
            isPaid: true
        },
        {
            id: 'g3',
            amount: 5000,
            description: 'Salário',
            category: 'Salário',
            accountId: 'acc1',
            recurrenceGroupId: gid,
            date: '2026-12-05',
            isPaid: false
        }
    ];
    const list = filterGainRowsForCivilYear(gains, 2027);
    const projected = list.filter((g) => isProjectedGainRow(g));
    assert.ok(projected.some((g) => String(g.date).startsWith('2027-01')));
    assert.ok(projected.some((g) => String(g.date).startsWith('2027-02')));
});

test('jan/2027: uma projeção de Salário por conta (séries antigas + Mês seguinte)', () => {
    const gains = [];
    for (let m = 0; m < 11; m += 1) {
        gains.push({
            id: `vi-${m}`,
            amount: 2770,
            description: 'Valor inteiro',
            category: 'Salário',
            accountId: 'itau',
            recurrenceGroupId: 'sal-a',
            date: `2026-${String(m + 1).padStart(2, '0')}-01`,
            isPaid: true
        });
    }
    for (let m = 8; m < 12; m += 1) {
        gains.push({
            id: `ms-${m}`,
            amount: 2700,
            description: 'Mês seguinte',
            category: 'Salário',
            accountId: 'itau',
            recurrenceGroupId: 'sal-b',
            date: `2026-${String(m + 1).padStart(2, '0')}-15`,
            isPaid: m < 11
        });
    }
    const jan2027Start = new Date(2027, 0, 1);
    const jan2027End = new Date(2027, 0, 31, 23, 59, 59, 999);
    const list = filterGainRowsForListPeriod(gains, jan2027Start, jan2027End);
    const salary = list.filter((g) => g.category === 'Salário');
    assert.equal(salary.length, 1);
    assert.equal(salary[0].amount, 2700);
    assert.match(String(salary[0].description ?? ''), /Mês seguinte/i);
});

test('buildGainSeriesIndex usa âncora mais antiga', () => {
    const gid = 'grp';
    const gains = [
        { id: 'b', recurrenceGroupId: gid, date: '2026-06-01', description: 'X', category: 'A', accountId: '1' },
        { id: 'a', recurrenceGroupId: gid, date: '2026-01-15', description: 'X', category: 'A', accountId: '1' }
    ];
    const idx = buildGainSeriesIndex(gains);
    const fpKey = [...idx.keys()].find((k) => k.startsWith('fp:') || k === `gid:${gid}`);
    assert.ok(fpKey);
    const meta = idx.get(fpKey);
    assert.equal(meta.template.id, 'b');
    assert.equal(meta.anchor.getMonth(), 0);
    assert.equal(meta.latestDate.getMonth(), 5);
});