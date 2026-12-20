/** Fixtures sintéticos — sem dados pessoais. */

export function emptyFinanceData(overrides = {}) {
    return {
        userProfile: { id: 'uid-a', name: 'User A', currency: 'BRL', financePreferences: {} },
        userAccounts: [],
        userExpenses: [],
        userGains: [],
        expenseSplitRequests: { outgoing: [], incoming: [] },
        cofrinhoBuckets: [],
        cofrinhoApplications: [],
        cofrinhoMonthlyBalances: [],
        ...overrides
    };
}

export function checkingAccount(id, extra = {}) {
    return {
        id,
        name: 'Conta principal',
        type: 'conta_corrente',
        balance: 0,
        initialBalance: 0,
        isPrimaryCash: true,
        holderUserId: 'uid-a',
        ...extra
    };
}

export function creditCard(id, extra = {}) {
    return {
        id,
        name: 'Cartão',
        type: 'cartao_credito',
        dueDay: 10,
        closeDay: 1,
        linkedAccountId: 'acct-cc',
        ...extra
    };
}