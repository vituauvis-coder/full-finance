import type { Trip, TripCofrinhoMeta, TripExpense, TripFinanceMovementLine } from '../types';
import type { TripDraft } from '../components/ViagemFicha';
import type { TripCreditAccountOption } from '../components/orcamento/ExpenseRow';

export const HOMOLOG_STORAGE_KEY = 'meu-mundo:homologacao:origem-v2-simples';

export const HOMOLOG_TRIP_ID = 'homolog-origem-v2-trip';
export const HOMOLOG_CARD_ID = 'homolog-card-atlas';
export const HOMOLOG_BANK_ID = 'homolog-bank-pix';
export const HOMOLOG_HOTEL_EXPENSE_ID = 'homolog-exp-hotel';
export const HOMOLOG_PIX_EXPENSE_ID = 'homolog-exp-pix';
export const HOMOLOG_MIXED_EXPENSE_ID = 'homolog-exp-mixed';
export const HOMOLOG_CONFIRMED_EXPENSE_ID = 'homolog-exp-confirmed';
export const HOMOLOG_FINANCE_HOTEL_ID = 'homolog-fin-hotel';
export const HOMOLOG_FINANCE_PIX_ID = 'homolog-fin-pix';
export const HOMOLOG_FINANCE_MIXED_ID = 'homolog-fin-mixed';
export const HOMOLOG_FINANCE_CONFIRMED_ID = 'homolog-fin-confirmed';
export const HOMOLOG_FINANCE_APORTE_ID = 'homolog-fin-aporte';

export const HOMOLOG_UNRELATED_COFRINHO = {
    id: 'homolog-cofrinho-lazer',
    name: 'Lazer (não relacionado)',
    remaining: 507.5
};

export const HOMOLOG_CARD: TripCreditAccountOption = {
    id: HOMOLOG_CARD_ID,
    name: 'Cartão Atlas fictício',
    closeDay: 1,
    dueDay: 7
};

export const HOMOLOG_BANK = { id: HOMOLOG_BANK_ID, name: 'Conta Pix fictícia' };

export const HOMOLOG_INSTALLMENT_DUES = ['2027-01-07', '2027-02-07', '2027-03-07'] as const;

const hotelExpense: TripExpense = {
    id: HOMOLOG_HOTEL_EXPENSE_ID,
    amount: 900,
    category: 'hospedagem',
    description: 'Hotel fictício 3x',
    spentOn: '2026-12-07',
    paymentMethod: 'credit_card',
    payment_method: 'credit_card',
    installments: 3,
    installment_count: 3,
    accountId: HOMOLOG_CARD_ID,
    account_id: HOMOLOG_CARD_ID,
    financeExpenseId: HOMOLOG_FINANCE_HOTEL_ID,
    finance_expense_id: HOMOLOG_FINANCE_HOTEL_ID,
    paidFromCofrinho: false,
    paid_from_cofrinho: false,
    fundingSource: 'renda_mensal',
    fundingConfirmed: false
};

const pixExpense: TripExpense = {
    id: HOMOLOG_PIX_EXPENSE_ID,
    amount: 200,
    category: 'extras',
    description: 'Pix fictício — seguro',
    spentOn: '2026-12-10',
    paymentMethod: 'pix',
    payment_method: 'pix',
    installments: 1,
    accountId: HOMOLOG_BANK_ID,
    account_id: HOMOLOG_BANK_ID,
    financeExpenseId: HOMOLOG_FINANCE_PIX_ID,
    finance_expense_id: HOMOLOG_FINANCE_PIX_ID,
    paidFromCofrinho: false,
    paid_from_cofrinho: false,
    fundingSource: 'renda_mensal',
    fundingConfirmed: false
};

const mixedExpense: TripExpense = {
    id: HOMOLOG_MIXED_EXPENSE_ID,
    amount: 600,
    category: 'passeios',
    description: 'Passeio fictício 3x misto',
    spentOn: '2026-12-08',
    paymentMethod: 'credit_card',
    payment_method: 'credit_card',
    installments: 3,
    installment_count: 3,
    accountId: HOMOLOG_CARD_ID,
    account_id: HOMOLOG_CARD_ID,
    financeExpenseId: HOMOLOG_FINANCE_MIXED_ID,
    finance_expense_id: HOMOLOG_FINANCE_MIXED_ID,
    paidFromCofrinho: false,
    paid_from_cofrinho: false,
    fundingSource: 'renda_mensal',
    fundingConfirmed: false,
    installmentFunding: {
        '1': 'renda_mensal',
        '2': 'cofrinho'
    }
};

const confirmedExpense: TripExpense = {
    id: HOMOLOG_CONFIRMED_EXPENSE_ID,
    amount: 150,
    category: 'comida',
    description: 'Jantar fictício confirmado',
    spentOn: '2026-12-11',
    paymentMethod: 'pix',
    payment_method: 'pix',
    installments: 1,
    accountId: HOMOLOG_BANK_ID,
    account_id: HOMOLOG_BANK_ID,
    financeExpenseId: HOMOLOG_FINANCE_CONFIRMED_ID,
    finance_expense_id: HOMOLOG_FINANCE_CONFIRMED_ID,
    paidFromCofrinho: false,
    paid_from_cofrinho: false,
    fundingSource: 'renda_mensal',
    fundingConfirmed: true
};

export function createHomologTrip(): Trip {
    return {
        id: HOMOLOG_TRIP_ID,
        title: 'Homologação origem no lançamento',
        startsOn: '2027-04-17',
        endsOn: '2027-05-15',
        statusOverride: null,
        budgetCaps: {
            hospedagem: 4000,
            comida: 2000,
            transporte: 1500,
            passeios: 1500,
            extras: 1000
        },
        payload: {
            tripGoal: 10000,
            trip_goal: 10000,
            destinations: [
                {
                    id: 'homolog-dest-1',
                    name: 'Lisboa fictícia',
                    latitude: 38.7223,
                    longitude: -9.1393
                }
            ],
            expenses: [hotelExpense, pixExpense, mixedExpense, confirmedExpense],
            stays: [],
            itinerary: [],
            legs: [],
            documents: [],
            checks: [],
            flight_segments: [],
            time_scenarios: [],
            budget_custom_categories: []
        }
    };
}

export function createHomologDraft(): TripDraft {
    const trip = createHomologTrip();
    return {
        title: trip.title,
        startsOn: trip.startsOn ?? '',
        endsOn: trip.endsOn ?? '',
        statusOverride: '',
        budgetCaps: { ...trip.budgetCaps },
        payload: structuredClone(trip.payload)
    };
}

export function createHomologFinanceMovements(): TripFinanceMovementLine[] {
    return [
        {
            id: HOMOLOG_FINANCE_APORTE_ID,
            tripExpenseId: null,
            amount: 2000,
            description: 'Aporte fictício — cofrinho da viagem',
            source: 'finance',
            ledgerKind: 'aporte',
            category: 'Cofrinho',
            date: '2026-12-01',
            author: { id: 'homolog-user', name: 'Homologação' },
            isPaid: true
        },
        {
            id: HOMOLOG_FINANCE_HOTEL_ID,
            tripExpenseId: HOMOLOG_HOTEL_EXPENSE_ID,
            amount: 900,
            description: 'Hotel fictício 3x',
            source: 'finance',
            ledgerKind: 'gasto',
            category: 'Viagens',
            date: '2026-12-07',
            author: { id: 'homolog-user', name: 'Homologação' },
            isPaid: false,
            installmentCount: 3,
            cashOutConfirmedPeriods: [HOMOLOG_INSTALLMENT_DUES[0]],
            account: {
                id: HOMOLOG_CARD_ID,
                closeDay: 1,
                dueDay: 7
            }
        },
        {
            id: HOMOLOG_FINANCE_PIX_ID,
            tripExpenseId: HOMOLOG_PIX_EXPENSE_ID,
            amount: 200,
            description: 'Pix fictício — seguro',
            source: 'finance',
            ledgerKind: 'gasto',
            category: 'Viagens',
            date: '2026-12-10',
            author: { id: 'homolog-user', name: 'Homologação' },
            isPaid: true
        },
        {
            id: HOMOLOG_FINANCE_MIXED_ID,
            tripExpenseId: HOMOLOG_MIXED_EXPENSE_ID,
            amount: 600,
            description: 'Passeio fictício 3x misto',
            source: 'finance',
            ledgerKind: 'gasto',
            category: 'Viagens',
            date: '2026-12-08',
            author: { id: 'homolog-user', name: 'Homologação' },
            isPaid: false,
            installmentCount: 3,
            cashOutConfirmedPeriods: [],
            account: {
                id: HOMOLOG_CARD_ID,
                closeDay: 1,
                dueDay: 7
            }
        },
        {
            id: HOMOLOG_FINANCE_CONFIRMED_ID,
            tripExpenseId: HOMOLOG_CONFIRMED_EXPENSE_ID,
            amount: 150,
            description: 'Jantar fictício confirmado',
            source: 'finance',
            ledgerKind: 'gasto',
            category: 'Viagens',
            date: '2026-12-11',
            author: { id: 'homolog-user', name: 'Homologação' },
            isPaid: true
        }
    ];
}

export function createHomologCofrinhoMeta(): TripCofrinhoMeta {
    return {
        aportes: 2000,
        gastosCofrinho: 0,
        rendimento: 0,
        remaining: 2000
    };
}

export type HomologStore = {
    draft: TripDraft;
    financeMovements: TripFinanceMovementLine[];
    walletUnavailable: boolean;
};

export function createHomologStore(): HomologStore {
    return {
        draft: createHomologDraft(),
        financeMovements: createHomologFinanceMovements(),
        walletUnavailable: false
    };
}

export function readHomologStore(): HomologStore {
    try {
        const raw = localStorage.getItem(HOMOLOG_STORAGE_KEY);
        if (!raw) return createHomologStore();
        const parsed = JSON.parse(raw) as HomologStore;
        if (!parsed?.draft?.payload) return createHomologStore();
        return {
            draft: parsed.draft,
            financeMovements: Array.isArray(parsed.financeMovements)
                ? parsed.financeMovements
                : createHomologFinanceMovements(),
            walletUnavailable: parsed.walletUnavailable === true
        };
    } catch {
        return createHomologStore();
    }
}

export function writeHomologStore(store: HomologStore) {
    localStorage.setItem(HOMOLOG_STORAGE_KEY, JSON.stringify(store));
}

export function syncHomologFinanceMovements(
    draft: TripDraft,
    previous: TripFinanceMovementLine[]
): TripFinanceMovementLine[] {
    const aporte = previous.find((line) => line.ledgerKind === 'aporte') ?? createHomologFinanceMovements()[0];
    const byExpense = new Map(
        previous.filter((line) => line.tripExpenseId).map((line) => [String(line.tripExpenseId), line])
    );
    const next: TripFinanceMovementLine[] = [aporte];
    for (const expense of draft.payload.expenses ?? []) {
        const prev = byExpense.get(String(expense.id));
        const isCard = (expense.paymentMethod ?? expense.payment_method) === 'credit_card';
        next.push({
            id: prev?.id ?? expense.financeExpenseId ?? expense.finance_expense_id ?? `homolog-fin-${expense.id}`,
            tripExpenseId: expense.id,
            amount: Number(expense.amount) || 0,
            description: String(expense.description ?? prev?.description ?? 'Lançamento fictício'),
            source: 'finance',
            ledgerKind: 'gasto',
            category: 'Viagens',
            date: expense.spentOn ?? prev?.date ?? null,
            author: prev?.author ?? { id: 'homolog-user', name: 'Homologação' },
            isPaid: prev?.isPaid === true,
            installmentCount: isCard ? Number(expense.installments ?? expense.installment_count ?? 1) || 1 : 1,
            cashOutConfirmedPeriods: prev?.cashOutConfirmedPeriods,
            account: isCard
                ? {
                      id: expense.accountId ?? expense.account_id ?? prev?.account?.id ?? HOMOLOG_CARD_ID,
                      closeDay: prev?.account?.closeDay ?? HOMOLOG_CARD.closeDay,
                      dueDay: prev?.account?.dueDay ?? HOMOLOG_CARD.dueDay
                  }
                : prev?.account ?? null
        });
    }
    return next;
}
