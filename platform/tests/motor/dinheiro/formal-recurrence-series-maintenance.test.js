import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    computeFormalSeriesBounds,
    findShadowInstallmentContract,
    isFormalMonthlySeriesMember,
    planFormalSeriesMonthsToMaterialize
} from '../../../../motor/dinheiro/formal-recurrence-series-maintenance.js';
import { cashOutConfirmedJsonForSeriesCompetence } from '../../../../motor/dinheiro/shadow-installment-cash-out.js';

const GID = 'g-loan';
const ACC = 'acc-1';

function peer(month, year = 2026) {
    return {
        id: `p-${year}-${month}`,
        accountId: ACC,
        description: 'Contrato finito',
        date: `${year}-${String(month).padStart(2, '0')}-01`,
        installmentCount: 1,
        recurringMonthly: false,
        recurrenceGroupId: GID
    };
}

function shadow(installments) {
    return {
        id: 'shadow',
        accountId: ACC,
        description: 'Contrato finito',
        date: '2026-01-01',
        installmentCount: installments,
        recurrenceGroupId: null,
        cashOutConfirmedPeriods: '[]'
    };
}

test('A — empréstimo finito 12× encerrado em dezembro não gera janeiro', () => {
    const peers = Array.from({ length: 12 }, (_, i) => peer(i + 1));
    const all = [...peers, shadow(12)];
    const now = new Date(2027, 0, 15, 12, 0, 0, 0);
    const plan = planFormalSeriesMonthsToMaterialize(peers, all, now);
    assert.equal(plan.length, 0);
    const bounds = computeFormalSeriesBounds(peers, all);
    assert.equal(bounds.contractEndOrd, bounds.startOrd + 11);
});

test('C — segunda leitura idempotente sem meses novos', () => {
    const peers = [peer(1), peer(2)];
    const all = [...peers, shadow(12)];
    const now = new Date(2026, 5, 1, 12, 0, 0, 0);
    const first = planFormalSeriesMonthsToMaterialize(peers, all, now);
    assert.ok(first.length >= 3);
    const simulated = [...peers];
    for (const slot of first) {
        simulated.push(peer(slot.monthIndex + 1, slot.year));
    }
    const second = planFormalSeriesMonthsToMaterialize(simulated, all, now);
    assert.equal(second.length, 0);
});

test('D — parcelamento ativo 24× em janeiro preenche lacunas até a competência civil atual', () => {
    const peers = Array.from({ length: 11 }, (_, i) => peer(i + 1));
    const all = [...peers, shadow(24)];
    const now = new Date(2027, 0, 10, 12, 0, 0, 0);
    const plan = planFormalSeriesMonthsToMaterialize(peers, all, now);
    assert.ok(plan.some((p) => p.year === 2026 && p.monthIndex === 11));
    assert.ok(plan.some((p) => p.year === 2027 && p.monthIndex === 0));
});

test('E — recorrência mensal infinita não é série formal de manutenção', () => {
    assert.equal(
        isFormalMonthlySeriesMember({
            recurrenceGroupId: GID,
            installmentCount: 1,
            recurringMonthly: true
        }),
        false
    );
});

test('F — confirmação em competência distinta não vaza para outro mês', () => {
    const sh = {
        cashOutConfirmedPeriods: JSON.stringify(['2026-12'])
    };
    assert.equal(cashOutConfirmedJsonForSeriesCompetence([sh], '2026-12-01'), JSON.stringify(['2026-12']));
    assert.equal(cashOutConfirmedJsonForSeriesCompetence([sh], '2027-01-01'), null);
});

test('sombra detectada por conta e descrição', () => {
    const peers = [peer(1), peer(2)];
    const s = shadow(12);
    assert.equal(findShadowInstallmentContract([...peers, s], peers)?.id, 'shadow');
});