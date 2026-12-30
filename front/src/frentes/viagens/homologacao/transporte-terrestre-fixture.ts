import type { Trip, TripDestination, TripFinanceMovementLine, TripGroundTransport, TripPayload } from '../types';
import type { TripDraft } from '../components/ViagemFicha';
import type { TaxFxQuotes } from '../api/trips';

export const HOMOLOG_TERRESTRE_STORAGE_KEY = 'meu-mundo:homologacao:transporte-terrestre';
export const HOMOLOG_TERRESTRE_TRIP_ID = 'homolog-transporte-terrestre-trip';
export const HOMOLOG_LEGACY_TRAIN_ID = 'homolog-legacy-train';
export const HOMOLOG_LINKED_EXPENSE_ID = 'homolog-exp-trem-porto-faro';
export const HOMOLOG_OPEN_EXPENSE_ID = 'homolog-exp-transfer-aeroporto';

export const HOMOLOG_TERRESTRE_QUOTES: TaxFxQuotes = {
    rates: { BRL: 1, EUR: 6.2, CNY: 0.78, USD: 5.5 },
    asOf: '2026-12-27',
    source: 'homologacao',
    stale: false
};

const destinations: TripDestination[] = [
    { id: 'homolog-porto', name: 'Porto', city: 'Porto', country: 'Portugal', kind: 'city', isPrincipal: true, latitude: 41.15, longitude: -8.61 },
    { id: 'homolog-lisboa', name: 'Lisboa', city: 'Lisboa', country: 'Portugal', kind: 'city', latitude: 38.72, longitude: -9.14 },
    { id: 'homolog-faro', name: 'Faro', city: 'Faro', country: 'Portugal', kind: 'city', latitude: 37.02, longitude: -7.93 }
];

const expenses = [
    {
        id: HOMOLOG_LINKED_EXPENSE_ID,
        amount: 300,
        category: 'transporte',
        description: 'Trem Porto → Faro fictício',
        spentOn: '2026-12-20'
    },
    {
        id: HOMOLOG_OPEN_EXPENSE_ID,
        amount: 120,
        category: 'transporte',
        description: 'Transfer aeroporto fictício',
        spentOn: '2026-12-21'
    },
    {
        id: 'homolog-exp-passeio',
        amount: 80,
        category: 'passeios',
        description: 'Passeio fictício fora da categoria',
        spentOn: '2026-12-22'
    }
];

const ground_transports: TripGroundTransport[] = [
    {
        id: HOMOLOG_LEGACY_TRAIN_ID,
        kind: 'train',
        amount: 0,
        tripDestinationId: 'homolog-porto'
    },
    {
        id: 'homolog-legacy-didi',
        kind: 'rideshare',
        title: 'DiDi fictício',
        amount: 0,
        tripDestinationId: 'homolog-porto'
    },
    {
        id: 'homolog-leg-porto-lisboa',
        scope: 'intercity',
        kind: 'train',
        title: 'Porto → Lisboa',
        fromName: 'Porto',
        toName: 'Lisboa',
        tripDestinationId: 'homolog-lisboa',
        departedOn: '2027-06-12',
        departTime: '09:10',
        arriveTime: '12:05',
        passengers: 2,
        travelClass: '2ª classe',
        currency: 'EUR',
        fxRate: 6.2,
        fxSource: 'manual',
        fxAsOf: '2026-12-20',
        amountMode: 'individual',
        estimatedAmount: 40,
        contractedAmount: 90,
        contractedCurrency: 'EUR',
        contractedFxRate: 6.2,
        contractedAmountMode: 'total',
        status: 'reservado',
        amount: 0,
        bookingURL: 'https://example.invalid/porto-lisboa'
    },
    {
        id: 'homolog-leg-porto-faro',
        scope: 'intercity',
        kind: 'train',
        title: 'Porto → Faro',
        fromName: 'Porto',
        toName: 'Faro',
        tripDestinationId: 'homolog-faro',
        departedOn: '2027-06-16',
        passengers: 2,
        currency: 'BRL',
        fxRate: 1,
        amountMode: 'total',
        estimatedAmount: 340,
        contractedAmount: 300,
        contractedCurrency: 'BRL',
        status: 'comprado',
        expenseId: HOMOLOG_LINKED_EXPENSE_ID,
        amount: 0
    },
    {
        id: 'homolog-local-lisboa',
        scope: 'local',
        kind: 'metro',
        title: 'Metrô Lisboa',
        tripDestinationId: 'homolog-lisboa',
        departedOn: '2027-06-12',
        periodEndOn: '2027-06-15',
        passengers: 2,
        currency: 'EUR',
        fxRate: 6.2,
        fxSource: 'reference',
        fxAsOf: '2026-12-27',
        amountMode: 'total',
        estimatedAmount: 80,
        status: 'previsto',
        amount: 0
    },
    {
        id: 'homolog-leg-lisboa-faro-wait',
        scope: 'intercity',
        kind: 'train',
        title: 'Lisboa → Faro',
        fromName: 'Lisboa',
        toName: 'Faro',
        tripDestinationId: 'homolog-faro',
        departedOn: '2027-06-16',
        departTime: '08:00',
        arriveTime: '11:10',
        passengers: 2,
        currency: 'EUR',
        fxRate: 6.2,
        fxSource: 'manual',
        amountMode: 'individual',
        estimatedAmount: 0,
        status: 'aguardando_vendas',
        amount: 0
    }
];

export const HOMOLOG_TERRESTRE_PAYLOAD: TripPayload = {
    destinations,
    expenses,
    stays: [],
    itinerary: [
        {
            id: 'homolog-day-1',
            dayKey: '2027-06-11',
            destinationId: 'homolog-porto',
            items: [
                {
                    id: 'homolog-activity-train',
                    title: 'Deslocamento preservado',
                    travelMode: 'ground',
                    groundTransportId: HOMOLOG_LEGACY_TRAIN_ID,
                    destinationId: 'homolog-porto'
                }
            ]
        }
    ],
    legs: [
        {
            id: 'homolog-leg-keep',
            fromName: 'Porto',
            toName: 'Lisboa',
            amount: 0,
            departedOn: '2027-06-12'
        }
    ],
    ground_transports,
    tripIdentity: {
        travelers: [
            { id: 'homolog-traveler-ana', fullName: 'Ana Lima' },
            { id: 'homolog-traveler-bruno', fullName: 'Bruno Reis' }
        ]
    }
};

export function createHomologTerrestreDraft(): TripDraft {
    return {
        title: 'Viagem Aurora fictícia',
        startsOn: '2027-06-10',
        endsOn: '2027-06-20',
        statusOverride: '',
        budgetCaps: { transporte: 2000, hospedagem: 1500 },
        payload: structuredClone(HOMOLOG_TERRESTRE_PAYLOAD)
    };
}

export function createHomologTerrestreTrip(): Trip {
    const draft = createHomologTerrestreDraft();
    return {
        id: HOMOLOG_TERRESTRE_TRIP_ID,
        title: draft.title,
        startsOn: draft.startsOn,
        endsOn: draft.endsOn,
        statusOverride: null,
        budgetCaps: draft.budgetCaps,
        payload: draft.payload
    };
}

export function createHomologTerrestreFinance(): TripFinanceMovementLine[] {
    return [
        {
            id: 'homolog-fin-trem',
            tripExpenseId: HOMOLOG_LINKED_EXPENSE_ID,
            amount: 300,
            description: 'Trem Porto → Faro fictício',
            source: 'finance',
            isPaid: true,
            author: { id: 'homolog-author', name: 'Homologação' }
        },
        {
            id: 'homolog-fin-transfer',
            tripExpenseId: HOMOLOG_OPEN_EXPENSE_ID,
            amount: 120,
            description: 'Transfer aeroporto fictício',
            source: 'finance',
            isPaid: false,
            author: { id: 'homolog-author', name: 'Homologação' }
        }
    ];
}

export type HomologTerrestreStore = {
    draft: TripDraft;
    financeMovements: TripFinanceMovementLine[];
};

export function createHomologTerrestreStore(): HomologTerrestreStore {
    return {
        draft: createHomologTerrestreDraft(),
        financeMovements: createHomologTerrestreFinance()
    };
}

export function readHomologTerrestreStore(): HomologTerrestreStore {
    try {
        const raw = localStorage.getItem(HOMOLOG_TERRESTRE_STORAGE_KEY);
        if (!raw) return createHomologTerrestreStore();
        const parsed = JSON.parse(raw) as HomologTerrestreStore;
        if (!parsed?.draft?.payload) return createHomologTerrestreStore();
        return parsed;
    } catch {
        return createHomologTerrestreStore();
    }
}

export function writeHomologTerrestreStore(store: HomologTerrestreStore) {
    localStorage.setItem(HOMOLOG_TERRESTRE_STORAGE_KEY, JSON.stringify(store));
}
