import test from 'node:test';
import assert from 'node:assert/strict';
import { getInstallmentDueDates } from '../../../../motor/dinheiro/credit-installments.js';
import { movementDateToJsDate } from '../../../../motor/dinheiro/movement-date.js';
import {
    expenseHideShadowContractAmongSeriesPeers,
    expenseListDisplayDueDate,
    expenseListDisplayLabelDate,
    expenseMatchesListPeriod,
    filterExpenseRowsForListPeriod,
    cardInvoiceMonthHasPaymentEvidence,
    isCardInvoiceLinePaidInListPeriod,
    resolveCreditBillingDays
} from '../../../../motor/dinheiro/expense-list-period.js';

test('resolveCreditBillingDays: fechamento padrão 1 se só vencimento', () => {
    assert.deepEqual(resolveCreditBillingDays({ dueDay: 25 }), { closeDay: 1, dueDay: 25 });
});

test('cartão Riachuelo: compra 22/12 após fechamento dia 3 vence em janeiro', () => {
    const dates = getInstallmentDueDates('2026-12-22', 10, 3, 13);
    assert.equal(dates.length, 10);
    assert.equal(dates[0].getFullYear(), 2027);
    assert.equal(dates[0].getMonth(), 0);
    assert.equal(dates[0].getDate(), 13);
    assert.equal(dates[9].getMonth(), 9);
});

test('cartão: compra em nov não entra na lista de nov se 1ª fatura é dez', () => {
    const card = { id: 'c1', type: 'cartao_credito', closeDay: 1, dueDay: 5 };
    const expense = {
        id: 'e1',
        amount: 1200,
        installmentCount: 3,
        date: '2026-11-19',
        accountId: 'c1'
    };
    const novStart = new Date(2026, 10, 1, 0, 0, 0, 0);
    const novEnd = new Date(2026, 10, 30, 23, 59, 59, 999);
    const dezStart = new Date(2026, 11, 1, 0, 0, 0, 0);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);

    assert.equal(expenseMatchesListPeriod(expense, card, novStart, novEnd), false);
    assert.equal(expenseMatchesListPeriod(expense, card, dezStart, dezEnd), true);
});

test('cartão: só dueDay cadastrado usa fechamento 1 (compra após corte → dez)', () => {
    const card = { id: 'c1', type: 'cartao_credito', dueDay: 25 };
    const expense = {
        id: 'e1',
        amount: 900,
        installmentCount: 3,
        date: '2026-11-19',
        accountId: 'c1'
    };
    const novEnd = new Date(2026, 10, 30, 23, 59, 59, 999);
    const novStart = new Date(2026, 10, 1);
    const dezStart = new Date(2026, 11, 1);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);

    assert.equal(expenseMatchesListPeriod(expense, card, novStart, novEnd), false);
    assert.equal(expenseMatchesListPeriod(expense, card, dezStart, dezEnd), true);
});

test('regressão Saídas: dateFrom/dateTo sincronizados do drawer ainda usam vencimento (não data da compra)', () => {
    const card = { id: 'c1', type: 'cartao_credito', closeDay: 1, dueDay: 5 };
    const expense = {
        id: 'e1',
        amount: 1200,
        installmentCount: 3,
        date: '2026-11-19',
        accountId: 'c1'
    };
    const dezStart = new Date(2026, 11, 1, 0, 0, 0, 0);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);

    const matched = filterExpenseRowsForListPeriod([expense], [card], dezStart, dezEnd, {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31'
    });
    assert.equal(matched.length, 1);
    assert.equal(matched[0].id, 'e1');
});
test('cartão: assinatura cobrada após o fechamento fica no mês da cobrança, não no vencimento', () => {
    const pj = { id: 'pj', type: 'cartao_credito', closeDay: 1, dueDay: 7 };
    const pf = { id: 'pf', type: 'cartao_credito', closeDay: 1, dueDay: 7 };
    const dezPj = {
        id: 'disney-dez-pj',
        description: 'DisneyPlus',
        category: 'Assinaturas',
        amount: 29.9,
        installmentCount: 1,
        date: '2026-12-07T15:00:00.000Z',
        accountId: 'pj'
    };
    const janPf = {
        id: 'disney-jan-pf',
        description: 'DisneyPlus',
        category: 'Assinaturas',
        amount: 29.9,
        installmentCount: 1,
        recurringMonthly: true,
        date: '2027-01-07T15:00:00.000Z',
        accountId: 'pf'
    };
    const dezStart = new Date(2026, 11, 1);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const janStart = new Date(2027, 0, 1);
    const janEnd = new Date(2027, 0, 31, 23, 59, 59, 999);

    assert.equal(expenseMatchesListPeriod(dezPj, pj, dezStart, dezEnd), true);
    assert.equal(expenseMatchesListPeriod(dezPj, pj, janStart, janEnd), false);

    const janRows = filterExpenseRowsForListPeriod([dezPj, janPf], [pj, pf], janStart, janEnd);
    assert.equal(janRows.length, 1);
    assert.equal(janRows[0].id, 'disney-jan-pf');
    assert.equal(janRows[0].accountId, 'pf');
});

test('fatura paga: assinatura cobrada após o fechamento usa o vencimento do mês listado', () => {
    const card = { id: 'inter', type: 'cartao_credito', closeDay: 1, dueDay: 7 };
    const amazon = {
        id: 'amazon',
        description: 'Amazon Music',
        category: 'Assinaturas',
        amount: 13.9,
        installmentCount: 1,
        recurringMonthly: true,
        date: '2026-12-07T15:00:00.000Z',
        accountId: 'inter',
        isPaid: false,
        cashOutConfirmedPeriods: JSON.stringify(['2026-12'])
    };
    const dezStart = new Date(2026, 11, 1);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const janStart = new Date(2027, 0, 1);
    const janEnd = new Date(2027, 0, 31, 23, 59, 59, 999);
    const now = new Date(2026, 11, 30);

    const cashDue = expenseListDisplayDueDate(amazon, card, dezStart, dezEnd);
    assert.equal(cashDue?.getFullYear(), 2027);
    assert.equal(cashDue?.getMonth(), 0);
    assert.equal(cashDue?.getDate(), 7);
    assert.equal(
        isCardInvoiceLinePaidInListPeriod(amazon, card, dezStart, dezEnd, null, now),
        true
    );
    assert.equal(
        isCardInvoiceLinePaidInListPeriod(amazon, card, janStart, janEnd, null, now),
        false
    );
});

test('fatura paga: linha sem confirmação própria acompanha o vencimento já quitado', () => {
    const card = { id: 'inter', type: 'cartao_credito', closeDay: 1, dueDay: 7 };
    const paidLine = {
        id: 'remedios',
        description: 'Remédios',
        category: 'Autocuidado',
        amount: 46.8,
        installmentCount: 1,
        date: '2026-11-28T15:00:00.000Z',
        accountId: 'inter',
        cashOutConfirmedPeriods: JSON.stringify(['2026-12-07']),
        cashOutPaidOn: JSON.stringify({ '2026-12-07': '2026-12-08' })
    };
    const youtube = {
        id: 'youtube',
        description: 'Youtube Music',
        category: 'Assinaturas',
        amount: 16.9,
        installmentCount: 1,
        recurringMonthly: true,
        date: '2026-12-07T15:00:00.000Z',
        accountId: 'inter',
        isPaid: false,
        cashOutConfirmedPeriods: null
    };
    const dezStart = new Date(2026, 11, 1);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const janStart = new Date(2027, 0, 1);
    const janEnd = new Date(2027, 0, 31, 23, 59, 59, 999);
    const now = new Date(2026, 11, 30);
    const siblings = [paidLine, youtube];

    assert.equal(cardInvoiceMonthHasPaymentEvidence(card, siblings, dezStart, dezEnd), true);
    assert.equal(
        isCardInvoiceLinePaidInListPeriod(youtube, card, dezStart, dezEnd, null, now, siblings),
        true
    );
    assert.equal(
        isCardInvoiceLinePaidInListPeriod(youtube, card, janStart, janEnd, null, now, siblings),
        false
    );
});

test('fatura paga: cobrança depois do vencimento não entra na fatura já quitada', () => {
    const card = { id: 'inter', type: 'cartao_credito', closeDay: 1, dueDay: 7 };
    const paidLine = {
        id: 'remedios',
        description: 'Remédios',
        category: 'Autocuidado',
        amount: 46.8,
        installmentCount: 1,
        date: '2026-11-28T15:00:00.000Z',
        accountId: 'inter',
        cashOutConfirmedPeriods: JSON.stringify(['2026-12-07']),
        cashOutPaidOn: JSON.stringify({ '2026-12-07': '2026-12-08' })
    };
    const chatgpt = {
        id: 'chatgpt',
        description: 'Chatgpt',
        category: 'Assinaturas',
        amount: 105,
        installmentCount: 1,
        recurringMonthly: true,
        date: '2026-12-22T15:00:00.000Z',
        accountId: 'inter',
        isPaid: false,
        cashOutConfirmedPeriods: null
    };
    const dezStart = new Date(2026, 11, 1);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const janStart = new Date(2027, 0, 1);
    const janEnd = new Date(2027, 0, 31, 23, 59, 59, 999);
    const now = new Date(2026, 11, 30);
    const siblings = [paidLine, chatgpt];

    assert.equal(expenseMatchesListPeriod(chatgpt, card, dezStart, dezEnd), false);
    assert.equal(expenseMatchesListPeriod(chatgpt, card, janStart, janEnd), true);
    assert.equal(
        isCardInvoiceLinePaidInListPeriod(chatgpt, card, dezStart, dezEnd, null, now, siblings),
        false
    );
    assert.equal(
        isCardInvoiceLinePaidInListPeriod(chatgpt, card, janStart, janEnd, null, now, siblings),
        false
    );
});

test('assinatura avulsa cobrada no dia 22 entra só na fatura de janeiro', () => {
    const card = { id: 'inter', type: 'cartao_credito', closeDay: 1, dueDay: 7 };
    const cursor = {
        id: 'cursor',
        description: 'Cursor',
        category: 'Assinaturas',
        amount: 155,
        installmentCount: 1,
        date: '2026-12-22T15:00:00.000Z',
        accountId: 'inter'
    };
    const dezStart = new Date(2026, 11, 1);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const janStart = new Date(2027, 0, 1);
    const janEnd = new Date(2027, 0, 31, 23, 59, 59, 999);

    assert.equal(expenseMatchesListPeriod(cursor, card, dezStart, dezEnd), false);
    assert.equal(expenseMatchesListPeriod(cursor, card, janStart, janEnd), true);
    assert.equal(
        filterExpenseRowsForListPeriod([cursor], [card], dezStart, dezEnd).some((row) => row.id === 'cursor'),
        false
    );
});

test('assinatura cobrada depois do vencimento entra na fatura do mês seguinte', () => {
    const card = { id: 'inter', type: 'cartao_credito', closeDay: 1, dueDay: 7 };
    const melimais = {
        id: 'melimais',
        description: 'Melimais',
        category: 'Assinaturas',
        amount: 10,
        installmentCount: 1,
        recurringMonthly: true,
        date: '2026-11-26T15:00:00.000Z',
        accountId: 'inter'
    };
    const novStart = new Date(2026, 10, 1);
    const novEnd = new Date(2026, 10, 30, 23, 59, 59, 999);
    const dezStart = new Date(2026, 11, 1);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);

    assert.equal(expenseMatchesListPeriod(melimais, card, novStart, novEnd), false);
    assert.equal(expenseMatchesListPeriod(melimais, card, dezStart, dezEnd), true);
});

test('cartão: série mensal (recurrenceGroupId) aparece no mês da cobrança', () => {
    const card = { id: 'c1', type: 'cartao_credito', closeDay: 1, dueDay: 5 };
    const cloud = {
        id: 'e-cloud',
        amount: 19.9,
        installmentCount: 1,
        recurrenceGroupId: 'serie-cloud',
        description: 'Cloud',
        date: '2026-12-07T12:00:00',
        accountId: 'c1'
    };
    const dezStart = new Date(2026, 11, 1);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const janStart = new Date(2027, 0, 1);
    const janEnd = new Date(2027, 0, 31, 23, 59, 59, 999);

    assert.equal(expenseMatchesListPeriod(cloud, card, dezStart, dezEnd), false);
    assert.equal(expenseMatchesListPeriod(cloud, card, janStart, janEnd), true);

    const janRows = filterExpenseRowsForListPeriod(
        [
            cloud,
            {
                ...cloud,
                id: 'e-cloud-jan',
                date: '2026-01-07T12:00:00'
            }
        ],
        [card],
        janStart,
        janEnd
    );
    assert.equal(janRows.length, 1);
    assert.equal(janRows[0].id, 'e-cloud');
});

test('coluna Data: compra avulsa no cartão mostra dia da compra (fatura lista pelo vencimento)', () => {
    const card = { id: 'c1', type: 'cartao_credito', closeDay: 1, dueDay: 5 };
    const grok = {
        id: 'e-grok',
        amount: 175,
        installmentCount: 1,
        isFixed: true,
        description: 'Grok',
        date: '2026-11-25T12:00:00',
        accountId: 'c1'
    };
    const dezStart = new Date(2026, 11, 1);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const label = expenseListDisplayLabelDate(grok, card, dezStart, dezEnd);
    assert.equal(label.getMonth(), 10);
    assert.equal(label.getDate(), 25);
    assert.equal(expenseMatchesListPeriod(grok, card, dezStart, dezEnd), true);
});

test('cartão: compra avulsa só com Fixa usa vencimento da fatura (não mês da compra)', () => {
    const card = { id: 'c1', type: 'cartao_credito', closeDay: 1, dueDay: 5 };
    const grok = {
        id: 'e-grok',
        amount: 175,
        installmentCount: 1,
        isFixed: true,
        description: 'Grok',
        date: '2026-11-25T12:00:00',
        accountId: 'c1'
    };
    const novStart = new Date(2026, 10, 1);
    const novEnd = new Date(2026, 10, 30, 23, 59, 59, 999);
    const dezStart = new Date(2026, 11, 1);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);

    assert.equal(expenseMatchesListPeriod(grok, card, novStart, novEnd), false);
    assert.equal(expenseMatchesListPeriod(grok, card, dezStart, dezEnd), true);
});

test('Saídas: referenceOnly (pré-âncora) ainda aparece no mês da competência — alinhado ao legacy', () => {
    const bank = { id: 'b1', type: 'conta_corrente' };
    const expense = {
        id: 'e-ref',
        amount: 200,
        date: '2026-01-15',
        accountId: 'b1',
        referenceOnly: true
    };
    const janStart = new Date(2026, 0, 1);
    const janEnd = new Date(2026, 0, 31, 23, 59, 59, 999);
    const matched = filterExpenseRowsForListPeriod([expense], [bank], janStart, janEnd, {});
    assert.equal(matched.length, 1);
    assert.equal(matched[0].id, 'e-ref');
});

test('conta: só Fixa (sem Recorrente mensal) NÃO projeta em 2027', () => {
    const bank = { id: 'b1', type: 'conta_corrente' };
    const row = {
        id: 'e-rent',
        amount: 200,
        installmentCount: 1,
        isFixed: true,
        description: 'Bruna',
        date: '2025-01-02T12:00:00',
        accountId: 'b1'
    };
    const jan27 = new Date(2027, 0, 1);
    const jan27End = new Date(2027, 0, 31, 23, 59, 59, 999);
    assert.equal(expenseMatchesListPeriod(row, bank, jan27, jan27End), false);
});

test('lista: contrato 12× some quando já há série mensal formal com mesma descrição', () => {
    const bank = { id: 'b1', type: 'conta_corrente' };
    const gid = 'grp-emp';
    const anchor = {
        id: 'anchor',
        description: 'Emprestimo reforma',
        accountId: 'b1',
        installmentCount: 12,
        amount: 14100,
        date: '2026-01-01T12:00:00',
        recurrenceGroupId: null
    };
    const monthly = {
        id: 'm12',
        description: 'Emprestimo reforma',
        accountId: 'b1',
        installmentCount: 1,
        amount: 1175,
        date: '2026-12-01T12:00:00',
        recurrenceGroupId: gid
    };
    const peer = { ...monthly, id: 'm11', date: '2026-11-01T12:00:00' };
    const all = [anchor, peer, monthly];
    assert.equal(expenseHideShadowContractAmongSeriesPeers(anchor, all), true);
    assert.equal(expenseHideShadowContractAmongSeriesPeers(monthly, all), false);
    const decStart = new Date(2026, 11, 1);
    const decEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const dec = filterExpenseRowsForListPeriod(all, [bank], decStart, decEnd);
    assert.equal(dec.some((r) => r.id === 'anchor'), false);
    assert.equal(dec.some((r) => r.id === 'm12'), true);
});

test('conta: série mensal com installmentCount legado 3 não projeta dez a partir de nov', () => {
    const bank = { id: 'b1', type: 'conta_corrente' };
    const novRow = {
        id: 'e-nov',
        amount: 1250,
        installmentCount: 3,
        isFixed: true,
        recurrenceGroupId: 'grp-div',
        date: '2026-11-05T12:00:00',
        accountId: 'b1',
        description: 'Divisão'
    };
    const dezStart = new Date(2026, 11, 1);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const janStart = new Date(2026, 0, 1);
    const janEnd = new Date(2026, 0, 31, 23, 59, 59, 999);
    assert.equal(expenseMatchesListPeriod(novRow, bank, dezStart, dezEnd), false);
    assert.equal(expenseMatchesListPeriod(novRow, bank, janStart, janEnd), false);
    const novStart = new Date(2026, 10, 1);
    const novEnd = new Date(2026, 10, 30, 23, 59, 59, 999);
    assert.equal(expenseMatchesListPeriod(novRow, bank, novStart, novEnd), true);
    const dueDez = expenseListDisplayDueDate(novRow, bank, dezStart, dezEnd);
    assert.equal(dueDez, null);
});

test('conta: série mensal (recurrenceGroupId) NÃO repete em 2027 — só o mês da linha', () => {
    const bank = { id: 'b1', type: 'conta_corrente' };
    const row = {
        id: 'e-serie',
        amount: 200,
        installmentCount: 1,
        isFixed: true,
        recurrenceGroupId: 'grp',
        date: '2026-12-02T12:00:00',
        accountId: 'b1'
    };
    const jan27 = new Date(2027, 0, 1);
    const jan27End = new Date(2027, 0, 31, 23, 59, 59, 999);
    assert.equal(expenseMatchesListPeriod(row, bank, jan27, jan27End), false);
});

test('conta: recurringMonthly (aluguel) aparece em todo mês a partir da 1ª cobrança', () => {
    const bank = { id: 'b1', type: 'conta_corrente' };
    const rent = {
        id: 'e-rent',
        amount: 200,
        installmentCount: 1,
        recurringMonthly: true,
        isFixed: true,
        description: 'Bruna',
        date: '2025-01-02T12:00:00',
        accountId: 'b1'
    };
    const jan25 = new Date(2025, 0, 1);
    const jan25End = new Date(2025, 0, 31, 23, 59, 59, 999);
    const mar26 = new Date(2026, 2, 1);
    const mar26End = new Date(2026, 2, 31, 23, 59, 59, 999);
    const dec24 = new Date(2024, 11, 1);
    const dec24End = new Date(2024, 11, 31, 23, 59, 59, 999);

    assert.equal(expenseMatchesListPeriod(rent, bank, jan25, jan25End), true);
    assert.equal(expenseMatchesListPeriod(rent, bank, mar26, mar26End), true);
    assert.equal(expenseMatchesListPeriod(rent, bank, dec24, dec24End), false);
});

test('cartão: série com cobrança no mês não projeta uma segunda linha', () => {
    const card = { id: 'inter', type: 'cartao_credito', closeDay: 1, dueDay: 7 };
    const gid = 'melimais';
    const nov = {
        id: 'nov',
        description: 'Melimais',
        category: 'Assinaturas',
        amount: 10,
        installmentCount: 1,
        recurrenceGroupId: gid,
        date: '2026-11-26T15:00:00.000Z',
        accountId: 'inter'
    };
    const dez = {
        ...nov,
        id: 'dez',
        date: '2026-12-26T15:00:00.000Z'
    };
    const dezStart = new Date(2026, 11, 1);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const rows = filterExpenseRowsForListPeriod([nov, dez], [card], dezStart, dezEnd);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, 'nov');
    assert.equal(rows[0].recurringMonthly, undefined);
});

test('cartão: mês sem lançamento segue o cartão da última cobrança, não o da primeira', () => {
    const pj = { id: 'pj', type: 'cartao_credito', closeDay: 1, dueDay: 7 };
    const pf = { id: 'pf', type: 'cartao_credito', closeDay: 1, dueDay: 7 };
    const gid = 'disney';
    const dez = {
        id: 'dez',
        description: 'DisneyPlus',
        category: 'Assinaturas',
        amount: 29.9,
        installmentCount: 1,
        recurrenceGroupId: gid,
        date: '2026-12-07T15:00:00.000Z',
        accountId: 'pj'
    };
    const jan = {
        ...dez,
        id: 'jan',
        date: '2027-01-07T15:00:00.000Z',
        accountId: 'pf'
    };
    const fevStart = new Date(2027, 1, 1);
    const fevEnd = new Date(2027, 1, 28, 23, 59, 59, 999);
    const rows = filterExpenseRowsForListPeriod([dez, jan], [pj, pf], fevStart, fevEnd);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].accountId, 'pf');
    assert.equal(rows[0].seriesAccountFrom, '2027-02-07');
    assert.equal(rows[0].seriesSourceId, 'jan');

    const dezStart = new Date(2026, 11, 1);
    const dezEnd = new Date(2026, 11, 31, 23, 59, 59, 999);
    const dezRows = filterExpenseRowsForListPeriod([dez, jan], [pj, pf], dezStart, dezEnd);
    assert.equal(dezRows.length, 1);
    assert.equal(dezRows[0].id, 'dez');
    assert.equal(dezRows[0].accountId, 'pj');
});

test('Saídas: cartão referenceOnly (compra pré-âncora) entra no mês do vencimento da parcela', () => {
    const card = { id: 'c1', type: 'cartao_credito', closeDay: 4, dueDay: 10 };
    const expense = {
        id: 'e-watch',
        amount: 1312,
        installmentCount: 12,
        date: '2026-01-05',
        accountId: 'c1',
        referenceOnly: true
    };
    // compra 05/01, fecha dia 4 → 1ª fatura vence 10/02
    const fevStart = new Date(2026, 1, 1);
    const fevEnd = new Date(2026, 1, 28, 23, 59, 59, 999);
    const junStart = new Date(2026, 5, 1);
    const junEnd = new Date(2026, 5, 30, 23, 59, 59, 999);

    assert.equal(filterExpenseRowsForListPeriod([expense], [card], fevStart, fevEnd, {}).length, 1);
    assert.equal(filterExpenseRowsForListPeriod([expense], [card], junStart, junEnd, {}).length, 1);
});
