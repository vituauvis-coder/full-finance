import test from 'node:test';
import assert from 'node:assert/strict';
import {
    accumulationFigures,
    availabilityDay,
    contributionMonthKeys,
    externalConfirmedAmount,
    installmentShares,
    monthEffort,
    paidAmount,
    suggestedFunding
} from '../../../../motor/viagens/trip-budget-flow.js';

test('pix do cofrinho já entra confirmado', () => {
    const funding = suggestedFunding({ amount: 100, paidFromCofrinho: true });
    assert.deepEqual(funding, { fundingSource: 'cofrinho', fundingConfirmed: true });
    assert.equal(externalConfirmedAmount({ amount: 100, paidFromCofrinho: true }), 0);
});

test('renda mensal sem confirmação não reduz a meta', () => {
    const expense = { amount: 799, paymentMethod: 'credit_card', fundingSource: 'renda_mensal' };
    assert.equal(suggestedFunding(expense).fundingConfirmed, false);
    assert.equal(externalConfirmedAmount(expense), 0);
});

test('origem externa confirmada reduz só o valor confirmado', () => {
    const whole = {
        amount: 799,
        fundingSource: 'renda_mensal',
        fundingConfirmed: true
    };
    assert.equal(externalConfirmedAmount(whole), 799);

    const mixed = {
        amount: 900,
        installments: 3,
        spentOn: '2026-12-07',
        fundingSource: 'cofrinho',
        fundingConfirmed: true,
        installmentFunding: {
            '2026-12-07': 'cofrinho',
            '2027-01-07': 'renda_mensal',
            '2027-02-07': 'renda_mensal'
        }
    };
    assert.equal(externalConfirmedAmount(mixed), 600);
});

test('parcelas somam o valor inteiro da despesa em centavos', () => {
    const expense = {
        amount: 100,
        installments: 3,
        spentOn: '2026-01-01',
        fundingSource: 'renda_mensal',
        fundingConfirmed: true
    };
    const shares = installmentShares(expense);
    const sum = shares.reduce((acc, share) => acc + share.amount, 0);
    assert.equal(sum, 100);
    assert.deepEqual(
        shares.map((share) => share.amount),
        [33.33, 33.33, 33.34]
    );
    assert.equal(externalConfirmedAmount(expense), 100);
});

test('sem saída ligada o pago é zero', () => {
    assert.equal(paidAmount({ amount: 100, spentOn: '2026-12-01' }, null), 0);
});

test('à vista entra inteiro só quando a saída está paga', () => {
    const expense = { amount: 512, spentOn: '2026-12-01', installments: 1 };
    assert.equal(paidAmount(expense, { isPaid: false }), 0);
    assert.equal(paidAmount(expense, { isPaid: true }), 512);
});

test('parcelado soma só a parcela quitada e não o valor integral de novo', () => {
    const expense = { amount: 900, installments: 3, spentOn: '2026-12-07' };
    const finance = { isPaid: false, cashOutConfirmedPeriods: ['2026-12-07'] };
    assert.equal(paidAmount(expense, finance), 300);
});

test('falta juntar devolve o que já saiu do cofrinho para a viagem', () => {
    const figures = accumulationFigures({
        totalCaps: 31600,
        expenses: [
            { amount: 1988.88, paidFromCofrinho: true },
            { amount: 4404, fundingSource: 'renda_mensal', fundingConfirmed: true },
            { amount: 512, fundingSource: 'renda_mensal' }
        ],
        saldoDisponivel: 9282,
        usadoViagem: 1988.88
    });
    assert.equal(figures.meta, 27196);
    assert.equal(figures.acumulado, 11270.88);
    assert.equal(figures.faltaJuntar, 15925.12);
});

test('embarque antes do dia do aporte tira esse mês da divisão', () => {
    const deposits = [{ recordedOn: '2026-01-15' }, { recordedOn: '2026-02-15' }];
    assert.equal(availabilityDay(deposits), 15);
    const keys = contributionMonthKeys({
        now: new Date('2026-03-01T12:00:00-03:00'),
        startsOn: '2026-04-10',
        deposits
    });
    assert.deepEqual(keys, ['2026-03']);
});

test('esforço soma aporte e renda e deixa o cofrinho de fora', () => {
    const open = monthEffort({ aporteRealizado: 0, aportePrevisto: 3082.62, externalDue: 799, cofrinhoDue: 500 });
    assert.equal(open.aporte, 3082.62);
    assert.equal(open.effort, 3881.62);
    const deposited = monthEffort({ aporteRealizado: 2000, aportePrevisto: 3082.62, externalDue: 0, cofrinhoDue: 500 });
    assert.equal(deposited.aporte, 2000);
    assert.equal(deposited.effort, 2000);
});

test('retirada que não é da viagem não entra no progresso', () => {
    const figures = accumulationFigures({
        totalCaps: 1000,
        expenses: [],
        saldoDisponivel: 400,
        usadoViagem: 0
    });
    assert.equal(figures.acumulado, 400);
    assert.equal(figures.faltaJuntar, 600);
});