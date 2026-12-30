import {
    confirmOriginPatch,
    externalConfirmedAmount,
    installmentShares
} from '@motor/viagens/trip-budget-flow.js';
import { installmentCount } from '@motor/viagens/trip-expense-payment.js';
import type { TripExpense, TripExpenseFundingSource } from '../../types';
import { formatBRL } from '../../utils/map-utils';

const FUNDING_SOURCES: { id: TripExpenseFundingSource; label: string }[] = [
    { id: 'cofrinho', label: 'Cofrinho' },
    { id: 'renda_mensal', label: 'Renda mensal' },
    { id: 'outra', label: 'Outra fonte' }
];

export type OriginFieldValue = TripExpenseFundingSource | 'indefinida' | 'mistas';

export type OriginDraft = {
    field: OriginFieldValue;
    shares: Record<string, TripExpenseFundingSource>;
};

type CardAccount = {
    closeDay?: number | null;
    dueDay?: number | null;
    closingDay?: number | null;
    dueDate?: number | null;
} | null;

type OriginShare = {
    index: number;
    indexKey: string;
    dueKey: string;
    amount: number;
    source: TripExpenseFundingSource;
    confirmed: boolean;
};

export function sourceLabel(source: TripExpenseFundingSource): string {
    return FUNDING_SOURCES.find((item) => item.id === source)?.label ?? source;
}

export function originShares(expense: TripExpense, cardAccount: CardAccount): OriginShare[] {
    return installmentShares(expense, cardAccount) as OriginShare[];
}

export function persistedOriginField(expense: TripExpense, cardAccount: CardAccount): OriginFieldValue {
    const shares = originShares(expense, cardAccount);
    const confirmed = shares.filter((share) => share.confirmed);
    if (confirmed.length === 0) return 'indefinida';
    const sources = [...new Set(confirmed.map((share) => share.source))];
    if (sources.length > 1) return 'mistas';
    return sources[0];
}

export function draftFromExpense(expense: TripExpense, cardAccount: CardAccount): OriginDraft {
    return {
        field: persistedOriginField(expense, cardAccount),
        shares: {}
    };
}

export function draftOriginField(
    expense: TripExpense,
    cardAccount: CardAccount,
    draft: OriginDraft
): OriginFieldValue {
    if (draft.field !== 'indefinida' && draft.field !== 'mistas') return draft.field;
    if (draft.field === 'mistas') return 'mistas';
    return persistedOriginField(expense, cardAccount);
}

function draftedSource(share: OriginShare, draft: OriginDraft): TripExpenseFundingSource | null {
    if (draft.field !== 'indefinida' && draft.field !== 'mistas') return draft.field;
    const override = draft.shares[share.indexKey];
    if (override) return override;
    if (share.confirmed) return share.source;
    return null;
}

export function originDraftDirty(
    expense: TripExpense,
    cardAccount: CardAccount,
    draft: OriginDraft
): boolean {
    const shares = originShares(expense, cardAccount);
    const installments = installmentCount(expense);
    if (installments <= 1) {
        const persisted = persistedOriginField(expense, cardAccount);
        return draft.field !== persisted && draft.field !== 'indefinida' && draft.field !== 'mistas';
    }
    if (draft.field !== 'indefinida' && draft.field !== 'mistas') {
        return shares.some((share) => !share.confirmed || share.source !== draft.field);
    }
    return shares.some((share) => {
        const next = draftedSource(share, draft);
        if (!share.confirmed) return next != null;
        return next != null && next !== share.source;
    });
}

export function confirmedOriginChanged(
    expense: TripExpense,
    cardAccount: CardAccount,
    draft: OriginDraft
): boolean {
    return originShares(expense, cardAccount).some((share) => {
        if (!share.confirmed) return false;
        const next = draftedSource(share, draft);
        return next != null && next !== share.source;
    });
}

export function previewOriginExpense(
    expense: TripExpense,
    cardAccount: CardAccount,
    draft: OriginDraft
): TripExpense {
    if (!originDraftDirty(expense, cardAccount, draft)) return expense;
    const shares: Record<string, TripExpenseFundingSource> = { ...draft.shares };
    for (const share of originShares(expense, cardAccount)) {
        const next = draftedSource(share, draft);
        if (next) shares[share.indexKey] = next;
    }
    const defaultSource =
        draft.field !== 'indefinida' && draft.field !== 'mistas'
            ? draft.field
            : expense.fundingSource ?? 'renda_mensal';
    return {
        ...expense,
        ...confirmOriginPatch(expense, cardAccount, { defaultSource, shares })
    };
}

export function originMetaPreview(
    expense: TripExpense,
    cardAccount: CardAccount,
    draft: OriginDraft,
    currentMeta: number
): { before: number; after: number; changed: boolean } {
    const preview = previewOriginExpense(expense, cardAccount, draft);
    const after =
        Math.round(
            (currentMeta + externalConfirmedAmount(expense, cardAccount) - externalConfirmedAmount(preview, cardAccount)) *
                100
        ) / 100;
    return { before: currentMeta, after, changed: after !== currentMeta };
}

export function ExpenseOriginEditor({
    expense,
    cardAccount = null,
    currentMeta,
    draft,
    onDraftChange
}: {
    expense: TripExpense;
    cardAccount?: CardAccount;
    currentMeta: number;
    draft: OriginDraft;
    onDraftChange: (next: OriginDraft) => void;
}) {
    const installments = installmentCount(expense);
    const persistedField = persistedOriginField(expense, cardAccount);
    const displayField = draftOriginField(expense, cardAccount, draft);
    const meta = originMetaPreview(expense, cardAccount, draft, currentMeta);
    const dirty = originDraftDirty(expense, cardAccount, draft);

    function applyField(nextField: OriginFieldValue) {
        if (nextField === 'mistas') {
            onDraftChange({ field: persistedField === 'mistas' ? 'mistas' : draft.field, shares: {} });
            return;
        }
        onDraftChange({ field: nextField, shares: {} });
    }

    const hint = (() => {
        if (installments <= 1) {
            if (persistedField === 'indefinida' && draft.field === 'indefinida') {
                return 'A origem pode ficar indefinida. A meta só muda depois de salvar uma fonte.';
            }
            return null;
        }
        if (draft.field !== 'indefinida' && draft.field !== 'mistas' && dirty) {
            return `A origem vale para a compra toda, nas ${installments} parcelas.`;
        }
        if (persistedField === 'mistas' && draft.field === 'mistas') {
            return 'Esta compra tem origens mistas. Escolher uma origem aplica a mesma fonte a todas as parcelas.';
        }
        return null;
    })();

    return (
        <div className="orc-exp-fund-simple">
            <select
                className="orc-exp-edit__input"
                value={displayField}
                aria-label="Origem do lançamento"
                onChange={(event) => applyField(event.target.value as OriginFieldValue)}
            >
                <option value="indefinida">Indefinida</option>
                {displayField === 'mistas' || persistedField === 'mistas' ? (
                    <option value="mistas">Origens mistas</option>
                ) : null}
                {FUNDING_SOURCES.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                        {opt.label}
                    </option>
                ))}
            </select>
            {hint ? <p className="orc-exp-edit__pay-hint orc-exp-fund__hint">{hint}</p> : null}

            {dirty ? (
                <p className="orc-exp-fund-simple__meta">
                    {meta.changed
                        ? `Ao salvar, a meta passa de ${formatBRL(meta.before)} para ${formatBRL(meta.after)}.`
                        : 'Ao salvar, a meta permanece a mesma.'}
                </p>
            ) : null}
        </div>
    );
}
