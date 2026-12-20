export type DayAgg = {
    totalSaida: number;
    totalEntrada: number;
    temFatura: boolean;
    nivelSaida: number;
    faturas: { cardId: string; cardName: string; amount: number; dueKey?: string }[];
};

import type { LedgerVisualBucket } from '../domain/ledgerItemVisual';

export type DayDetailItem = {
    id: string;
    kind: 'invoice' | 'expense' | 'gain' | 'rateio';
    title: string;
    amount: number;
    bank: string;
    tag: string;
    status: string;
    pending: boolean;
    bucket?: LedgerVisualBucket;
    cashOutConfirm?: {
        expenseId: string;
        periodKey: string;
        batch?: { expenseId: string; periodKey: string }[];
    };
    estornoExpectativa?: boolean;
    rateioPendente?: boolean;
    rateioDirection?: 'incoming' | 'outgoing';
    ledgerCarryMonth?: boolean;
    paidFromCofrinho?: boolean;
    cardInvoicePayment?: boolean;
    linkedCashAccountId?: string;
};