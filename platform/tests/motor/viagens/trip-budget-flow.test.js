import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDayKeyFromDate } from '../../../../motor/dinheiro/cash-out-periods.js';
import { getInstallmentDueDates } from '../../../../motor/dinheiro/credit-installments.js';
import {
    accumulationFigures,
    availabilityDay,
    buildMonthlyPlanRows,
    contributionMonthKeys,
    confirmOriginPatch,
    expenseLaunchView,
    externalConfirmedAmount,
    fundingFigures,
    installmentShares,
    rekeyInstallmentFunding,
    monthEffort,
    monthFundingDues,
    paidAmount,
    suggestedFunding
} from '../../../../motor/viagens/trip-budget-flow.js';
import { forecast } from '../../../../motor/viagens/trip-reserve-pace-engine.js';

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

test('parcelado pago segue o vencimento da fatura do cartão', () => {
    const card = { closeDay: 1, dueDay: 10 };
    const expense = { amount: 900, installments: 3, spentOn: '2026-12-07' };
    const dueKey = calendarDayKeyFromDate(getInstallmentDueDates('2026-12-07', 3, card.closeDay, card.dueDay)[0]);
    const finance = { isPaid: false, cashOutConfirmedPeriods: [dueKey], account: card };
    const share = installmentShares(expense, card)[0];
    assert.equal(share.dueKey, dueKey);
    assert.equal(paidAmount(expense, finance), share.amount);
});

test('soma de meses não pula o mês quando o dia não existe', () => {
    const january = { amount: 200, installments: 2, spentOn: '2026-01-31', fundingConfirmed: true };
    assert.equal(installmentShares(january)[1].dueKey, '2026-02-28');
    const leap = { amount: 200, installments: 2, spentOn: '2024-01-31', fundingConfirmed: true };
    assert.equal(installmentShares(leap)[1].dueKey, '2024-02-29');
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

test('forecast usa os mesmos meses de aporte da tela', () => {
    const deposits = [{ recordedOn: '2026-01-15' }, { recordedOn: '2026-02-15' }];
    const now = new Date('2026-03-01T12:00:00-03:00');
    const keys = contributionMonthKeys({ now, startsOn: '2026-04-10', deposits });
    const pace = forecast({
        goal: 1000,
        deposits,
        startsOn: '2026-04-10',
        now,
        remaining: 400,
        contributionKeys: keys
    });
    assert.deepEqual(keys, ['2026-03']);
    assert.deepEqual(pace.remainingMonthKeys, keys);
    assert.equal(pace.monthsLeft, 1);
    assert.equal(pace.monthlyNeed, 400);
});

test('origem pendente cobre a meta e não vira retirada efetiva', () => {
    const expenses = [
        { amount: 512, fundingSource: 'renda_mensal' },
        { amount: 1988.88, paidFromCofrinho: true }
    ];
    const funding = fundingFigures({
        expenses,
        retiradaEfetiva: 1988.88
    });
    const figures = accumulationFigures({
        totalCaps: 31600,
        expenses,
        saldoDisponivel: 9282,
        usadoViagem: funding.retiradaEfetiva
    });
    assert.equal(funding.origemPendente, 512);
    assert.equal(funding.origemCofrinhoConfirmada, 1988.88);
    assert.equal(funding.origemExternaConfirmada, 0);
    assert.equal(funding.retiradaEfetiva, 1988.88);
    assert.equal(figures.meta, 31600);
    assert.equal(figures.usadoViagem, 1988.88);
});

test('fluxo do mês separa cofrinho confirmado de origem pendente', () => {
    const expenses = [
        {
            amount: 799,
            spentOn: '2026-11-16',
            paymentMethod: 'credit_card',
            fundingSource: 'renda_mensal'
        },
        {
            amount: 1988.88,
            spentOn: '2026-11-18',
            paidFromCofrinho: true
        }
    ];
    const cardFor = (expense) =>
        expense.paymentMethod === 'credit_card' ? { closeDay: 1, dueDay: 7 } : null;
    const dezembro = monthFundingDues(expenses, '2026-12', cardFor);
    const novembro = monthFundingDues(expenses, '2026-11', cardFor);
    assert.equal(dezembro.origemPendente, 799);
    assert.equal(dezembro.origemCofrinhoConfirmada, 0);
    assert.equal(novembro.origemCofrinhoConfirmada, 1988.88);
    assert.equal(novembro.origemPendente, 0);
});

test('planejamento mensal separa pendente de retirada efetiva', () => {
    const expenses = [
        {
            amount: 512,
            spentOn: '2026-11-12',
            fundingSource: 'renda_mensal'
        },
        {
            amount: 1988.88,
            spentOn: '2026-11-18',
            paidFromCofrinho: true
        }
    ];
    const rows = buildMonthlyPlanRows({
        expenses,
        financeLines: [
            {
                ledgerKind: 'gasto_cofrinho',
                tripExpenseId: 'taxa',
                amount: 1988.88,
                date: '2026-11-18'
            }
        ],
        depositsByMonth: { '2026-12': 50 },
        contributionMonthKeys: ['2026-12', '2027-01'],
        monthlyNeed: 4927.25,
        currentMonthKey: '2026-12',
        startsOn: '2027-04-17',
        endsOn: '2027-05-15'
    });
    const novembro = rows.find((row) => row.monthKey === '2026-11');
    const dezembro = rows.find((row) => row.monthKey === '2026-12');
    const maio = rows.find((row) => row.monthKey === '2027-05');
    assert.equal(novembro.origemPendente, 512);
    assert.equal(novembro.origemCofrinhoConfirmada, 1988.88);
    assert.equal(novembro.retiradaEfetiva, 1988.88);
    assert.equal(novembro.aportePrevisto, 0);
    assert.equal(dezembro.aportePrevisto, 4927.25);
    assert.equal(dezembro.aporteRealizado, 50);
    assert.equal(dezembro.effort, 50);
    assert.ok(maio);
    assert.equal(maio.contributionMonth, false);
});

test('lançamento pendente não aparece como cofrinho confirmado', () => {
    const view = expenseLaunchView({ amount: 512, fundingSource: 'renda_mensal' }, null, { isPaid: true });
    assert.equal(view.originLabel, 'Origem pendente');
    assert.equal(view.confirmationLabel, 'Pendente');
    assert.equal(view.pending, true);
    assert.equal(view.financeLabel, 'Pago');
});

test('origem definida na compra vale para todas as parcelas', () => {
    const card = { closeDay: 1, dueDay: 7 };
    const expense = {
        amount: 900,
        installments: 3,
        spentOn: '2026-12-07',
        paymentMethod: 'credit_card',
        fundingSource: 'renda_mensal',
        installmentFunding: { '2027-01-07': 'renda_mensal' }
    };
    const shares = installmentShares(expense, card);
    assert.equal(shares[0].dueKey, '2027-01-07');
    assert.equal(shares[1].dueKey, '2027-02-07');
    assert.equal(shares.every((share) => share.confirmed === true), true);
    assert.equal(shares.every((share) => share.source === 'renda_mensal'), true);
    assert.equal(externalConfirmedAmount(expense, card), 900);
    assert.equal(expenseLaunchView(expense, card).originLabel, 'Renda mensal');
});

test('mapa parcial com a mesma origem confirma a compra parcelada inteira', () => {
    const expense = {
        amount: 3605,
        installments: 12,
        spentOn: '2026-11-18',
        paymentMethod: 'credit_card',
        fundingConfirmed: false,
        installmentFunding: {
            '2026-12-10': 'renda_mensal',
            '2027-01-10': 'renda_mensal',
            '2027-03-10': 'renda_mensal'
        }
    };
    const card = { closeDay: 4, dueDay: 10 };
    const shares = installmentShares(expense, card);
    assert.equal(shares.length, 12);
    assert.equal(shares.every((share) => share.confirmed === true), true);
    assert.equal(expenseLaunchView(expense, card).originLabel, 'Renda mensal');
    assert.equal(expenseLaunchView(expense, card).confirmationLabel, 'Confirmada');
});

test('origem sugerida da parcela não entra como confirmada', () => {
    const shares = installmentShares({
        amount: 900,
        installments: 3,
        spentOn: '2026-12-07',
        fundingSource: 'renda_mensal'
    });
    assert.equal(shares.every((share) => share.confirmed === false), true);
    assert.equal(shares.every((share) => share.source === 'renda_mensal'), true);
});

test('identidade pelo número da parcela sobrevive à troca de vencimento', () => {
    const expense = {
        amount: 900,
        installments: 3,
        spentOn: '2026-12-07',
        paymentMethod: 'credit_card',
        installmentFunding: { '1': 'cofrinho', '2': 'renda_mensal' }
    };
    const before = installmentShares(expense, { closeDay: 1, dueDay: 7 });
    const after = installmentShares(expense, { closeDay: 4, dueDay: 10 });
    assert.equal(before[0].confirmed, true);
    assert.equal(after[0].source, 'cofrinho');
    assert.equal(after[0].confirmed, true);
    assert.equal(after[1].source, 'renda_mensal');
    assert.equal(after[1].confirmed, true);
    assert.equal(after[2].confirmed, false);
    assert.notEqual(before[0].dueKey, after[0].dueKey);
});

test('rekey preserva confirmação pelo número da parcela quando o ciclo muda', () => {
    const expense = {
        amount: 900,
        installments: 3,
        spentOn: '2026-12-07',
        paymentMethod: 'credit_card',
        installmentFunding: { '2027-01-07': 'renda_mensal' }
    };
    const next = { ...expense };
    const map = rekeyInstallmentFunding(expense, next, { closeDay: 1, dueDay: 7 }, { closeDay: 4, dueDay: 10 });
    assert.deepEqual(map, { '1': 'renda_mensal', '2': 'renda_mensal', '3': 'renda_mensal' });
    const shares = installmentShares({ ...next, installmentFunding: map }, { closeDay: 4, dueDay: 10 });
    assert.equal(shares.every((share) => share.confirmed === true), true);
    assert.equal(shares.every((share) => share.source === 'renda_mensal'), true);
});

test('salvar origem em lote preserva parcela já confirmada', () => {
    const card = { closeDay: 1, dueDay: 7 };
    const expense = {
        amount: 900,
        installments: 3,
        spentOn: '2026-12-07',
        installmentFunding: { '1': 'outra' }
    };
    const patch = confirmOriginPatch(expense, card, {
        defaultSource: 'renda_mensal',
        shares: { '1': 'outra', '2': 'renda_mensal', '3': 'renda_mensal' }
    });
    assert.equal(patch.installmentFunding['1'], 'outra');
    assert.equal(patch.installmentFunding['2'], 'renda_mensal');
    assert.equal(patch.fundingConfirmed, true);
    const saved = { ...expense, ...patch };
    const shares = installmentShares(saved, card);
    assert.equal(shares[0].source, 'outra');
    assert.equal(shares[1].confirmed, true);
    assert.equal(externalConfirmedAmount(saved, card), 900);
});

test('confirmar origem não marca paidFromCofrinho', () => {
    const patch = confirmOriginPatch(
        { amount: 200, paymentMethod: 'pix', fundingSource: 'renda_mensal', paidFromCofrinho: false },
        null,
        { defaultSource: 'cofrinho', shares: {} }
    );
    assert.equal(patch.fundingSource, 'cofrinho');
    assert.equal(patch.fundingConfirmed, true);
    assert.equal('paidFromCofrinho' in patch, false);
});

test('salvar origem não altera accountId nem financeExpenseId', () => {
    const card = { closeDay: 1, dueDay: 7 };
    const expense = {
        id: 'homolog-exp-hotel',
        amount: 900,
        installments: 3,
        spentOn: '2026-12-07',
        accountId: 'homolog-card-atlas',
        financeExpenseId: 'homolog-fin-hotel',
        paidFromCofrinho: false
    };
    const patch = confirmOriginPatch(expense, card, {
        defaultSource: 'cofrinho',
        shares: { '1': 'cofrinho', '2': 'cofrinho', '3': 'cofrinho' }
    });
    const saved = { ...expense, ...patch };
    assert.equal(saved.accountId, 'homolog-card-atlas');
    assert.equal(saved.financeExpenseId, 'homolog-fin-hotel');
    assert.equal(saved.paidFromCofrinho, false);
    assert.equal('accountId' in patch, false);
});

test('homologação origem v2: baseline fictício bate com o motor', () => {
    const card = { closeDay: 1, dueDay: 7 };
    const hotel = {
        amount: 900,
        installments: 3,
        spentOn: '2026-12-07',
        paymentMethod: 'credit_card',
        fundingConfirmed: false
    };
    const pix = { amount: 200, paymentMethod: 'pix', fundingConfirmed: false };
    const hotelPaid = paidAmount(
        hotel,
        { isPaid: false, installmentCount: 3, cashOutConfirmedPeriods: ['2027-01-07'], account: card },
        card
    );
    const pixPaid = paidAmount(pix, { isPaid: true }, null);
    assert.equal(hotelPaid, 300);
    assert.equal(pixPaid, 200);
    const acc = accumulationFigures({
        totalCaps: 10000,
        expenses: [hotel, pix],
        saldoDisponivel: 2000,
        usadoViagem: 0,
        cardAccountFor: () => card
    });
    const fund = fundingFigures({
        expenses: [hotel, pix],
        cardAccountFor: () => card,
        retiradaEfetiva: 0
    });
    assert.equal(acc.meta, 10000);
    assert.equal(acc.faltaJuntar, 8000);
    assert.equal(fund.origemPendente, 1100);
});