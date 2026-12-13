import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    cardInstallmentAmount,
    installmentCount,
    normalizePaymentMethod,
    paidFromCofrinho as expensePaidFromCofrinho
} from '@motor/viagens/trip-expense-payment.js';
import { installmentShares, suggestedFunding } from '@motor/viagens/trip-budget-flow.js';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { DeleteIcon } from '../../../../components/icons/DeleteIcon';
import type {
    TripDestination,
    TripExpense,
    TripExpenseFundingSource,
    TripExpensePaymentMethod,
    TripPayload
} from '../../types';
import { formatBRL } from '../../utils/map-utils';
import { formatOrcamentoLedgerDate } from '../../utils/trip-dates';
import { ExpenseDateField } from './ExpenseDateField';
import {
    ORCAMENTO_CATEGORIES,
    orcamentoCategoryLabel,
    visibleBuiltinOrcamentoCategories,
    type OrcamentoCategoryId
} from './orcamento-model';

function expenseCategorySelectValue(ex: TripExpense): string {
    if (ex.customCategoryId) return `custom:${ex.customCategoryId}`;
    return ex.category ?? 'extras';
}

function expenseCategoryLabel(ex: TripExpense, payload?: TripPayload | null): string {
    if (ex.customCategoryId) {
        const custom = payload?.budgetCustomCategories ?? payload?.budget_custom_categories ?? [];
        return custom.find((c) => c.id === ex.customCategoryId)?.label?.trim() || 'Extra';
    }
    const catId = ex.category ?? 'extras';
    const def = ORCAMENTO_CATEGORIES.find((c) => c.id === catId);
    return orcamentoCategoryLabel(payload, catId, def?.label ?? String(catId));
}

export function expenseDescriptionValue(ex: TripExpense): string {
    if (ex.description != null && ex.description !== '') return ex.description;
    const legacy = (ex as { title?: string }).title;
    return legacy != null ? legacy : '';
}

const FUNDING_SOURCES: { id: TripExpenseFundingSource; label: string }[] = [
    { id: 'cofrinho', label: 'Cofrinho' },
    { id: 'renda_mensal', label: 'Renda mensal' },
    { id: 'outra', label: 'Outra fonte' }
];

function FundingSourcePicker({
    selected,
    onSelect,
    groupLabel
}: {
    selected: TripExpenseFundingSource;
    onSelect: (source: TripExpenseFundingSource) => void;
    groupLabel: string;
}) {
    return (
        <div
            className="orc-exp-pay orc-exp-pay--inline orc-exp-fund"
            role="group"
            aria-label={groupLabel}
        >
            {FUNDING_SOURCES.map((opt) => (
                <button
                    key={opt.id}
                    type="button"
                    className={`orc-exp-pay__opt orc-exp-fund__opt${
                        selected === opt.id ? ' orc-exp-fund__opt--active is-active' : ''
                    }`}
                    onClick={() => onSelect(opt.id)}
                >
                    {opt.label}
                </button>
            ))}
        </div>
    );
}

function parseAmountInput(raw: string): number {
    const norm = raw.trim().replace(/\s/g, '').replace(',', '.');
    if (!norm) return 0;
    const n = Number(norm);
    return Number.isFinite(n) && n >= 0 ? n : 0;
}

function ExpenseAmountField({
    amount,
    onCommit
}: {
    amount: number;
    onCommit: (n: number) => void;
}) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState('');
    const cancelRef = useRef(false);

    function beginEdit() {
        setEditing(true);
        setDraft(amount > 0 ? String(amount) : '');
    }

    function commit() {
        setEditing(false);
        onCommit(parseAmountInput(draft));
    }

    function handleBlur() {
        if (cancelRef.current) {
            cancelRef.current = false;
            setEditing(false);
            return;
        }
        if (!editing) return;
        commit();
    }

    const shown = editing ? draft : amount > 0 ? formatBRL(amount) : '';

    return (
        <input
            type="text"
            inputMode="decimal"
            className="orc-exp-edit__input orc-exp-edit__input--amount"
            placeholder="R$ 0,00"
            aria-label="Valor do lançamento"
            value={shown}
            onFocus={beginEdit}
            onBlur={handleBlur}
            onChange={(e) => {
                if (editing) setDraft(e.target.value);
            }}
            onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'Escape') {
                    cancelRef.current = true;
                    e.currentTarget.blur();
                }
            }}
        />
    );
}

function ExpenseInstallmentsField({
    installments,
    onCommit
}: {
    installments: number;
    onCommit: (n: number) => void;
}) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState('');
    const cancelRef = useRef(false);

    function beginEdit() {
        setEditing(true);
        setDraft(String(installments));
    }

    function commit() {
        setEditing(false);
        const raw = draft.replace(/\D/g, '');
        if (!raw || Number(raw) === 0) {
            setDraft(String(installments));
            return;
        }
        const n = Math.min(48, Math.max(1, Number(raw)));
        onCommit(n);
    }

    function handleBlur() {
        if (cancelRef.current) {
            cancelRef.current = false;
            setEditing(false);
            setDraft(String(installments));
            return;
        }
        if (!editing) return;
        commit();
    }

    const shown = editing ? draft : String(installments);

    return (
        <input
            type="text"
            inputMode="numeric"
            className="orc-exp-edit__input orc-exp-edit__input--inst"
            value={shown}
            aria-label="Número de parcelas"
            onFocus={beginEdit}
            onBlur={handleBlur}
            onChange={(e) => {
                if (editing) setDraft(e.target.value.replace(/\D/g, ''));
            }}
            onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'Escape') {
                    cancelRef.current = true;
                    e.currentTarget.blur();
                }
            }}
        />
    );
}

export type TripCreditAccountOption = {
    id: string;
    name: string;
    closeDay?: number | null;
    dueDay?: number | null;
    closingDay?: number | null;
    dueDate?: number | null;
};
export type TripBankAccountOption = { id: string; name: string };

type Props = {
    ex: TripExpense;
    destinations: TripDestination[];
    creditAccounts: TripCreditAccountOption[];
    /** Ciclo do cartão desta despesa (linha do Dinheiro ou cartão já carregado). */
    cardAccount?: {
        id?: string | null;
        closeDay?: number | null;
        dueDay?: number | null;
        closingDay?: number | null;
        dueDate?: number | null;
    } | null;
    bankAccounts?: TripBankAccountOption[];
    layout?: 'cards' | 'table';
    isEditing: boolean;
    onStartEdit: () => void;
    onEndEdit: () => void;
    onChange: (e: TripExpense) => void;
    onDelete: () => void;
    tripPayload?: TripPayload | null;
    author?: { id: string; name: string } | null;
};

export function ExpenseRow({
    ex,
    destinations,
    creditAccounts,
    cardAccount = null,
    bankAccounts = [],
    layout = 'cards',
    isEditing,
    onStartEdit,
    onEndEdit,
    onChange,
    onDelete,
    tripPayload = null,
    author = null
}: Props) {
    const cardRef = useRef<HTMLLIElement>(null);
    const payMethod = normalizePaymentMethod(ex.paymentMethod ?? ex.payment_method);
    const accountId = ex.accountId ?? ex.account_id ?? '';
    const installments = installmentCount(ex);
    const parcela = cardInstallmentAmount(ex);

    function sharesOf(
        expense: TripExpense,
        card: Props['cardAccount'] = cardAccount
    ) {
        return installmentShares(expense, card);
    }

    function rekeyInstallmentFunding(
        expense: TripExpense,
        next: TripExpense,
        nextCard: Props['cardAccount']
    ): TripExpense {
        if (installmentCount(expense) <= 1) return next;
        const oldShares = sharesOf(expense, cardAccount);
        const newShares = sharesOf(next, nextCard);
        const map = expense.installmentFunding ?? {};
        const installmentFunding: Record<string, TripExpenseFundingSource> = {};
        for (let i = 0; i < oldShares.length && i < newShares.length; i += 1) {
            const source = map[oldShares[i].dueKey];
            if (source != null) installmentFunding[newShares[i].dueKey] = source;
        }
        return { ...next, installmentFunding };
    }
    const amount = Number(ex.amount ?? 0) || 0;
    const title = expenseDescriptionValue(ex).trim();
    const destName = destinations.find((d) => d.id === ex.destinationId)?.name ?? '';
    const catLabel = expenseCategoryLabel(ex, tripPayload);

    function setPaymentMethod(method: TripExpensePaymentMethod) {
        if (method === 'credit_card') {
            onChange({
                ...ex,
                paymentMethod: method,
                payment_method: method,
                installments: Math.max(1, installments),
                accountId: null,
                account_id: null
            });
            return;
        }
        const promoted = avistaFundingFromInstallmentMap(ex);
        const { installmentFunding: _drop, ...rest } = ex;
        onChange({
            ...rest,
            ...promoted,
            paymentMethod: method,
            payment_method: method,
            installments: 1,
            accountId: null,
            account_id: null
        });
    }

    function avistaFundingFromInstallmentMap(expense: TripExpense): Partial<TripExpense> {
        const map = expense.installmentFunding ?? {};
        const shares = sharesOf(expense);
        if (shares.length === 0) {
            return {};
        }
        const explicit = shares.map((share) => map[share.dueKey]);
        const allExplicit = explicit.every((source) => source != null);
        if (!allExplicit) {
            return {};
        }
        if (explicit.every((source) => source === 'cofrinho')) {
            return {
                fundingSource: 'cofrinho',
                fundingConfirmed: true,
                paidFromCofrinho: true,
                paid_from_cofrinho: true
            };
        }
        const single = explicit[0];
        if (explicit.every((source) => source === single)) {
            return {
                fundingSource: single,
                fundingConfirmed: true,
                paidFromCofrinho: false,
                paid_from_cofrinho: false
            };
        }
        return {};
    }

    function pruneInstallmentFundingForCount(n: number): TripExpense {
        if (n <= 1) {
            const avista = avistaFundingFromInstallmentMap(ex);
            const { installmentFunding: _drop, ...rest } = ex;
            return { ...rest, installments: n, ...avista };
        }
        const draft = { ...ex, installments: n };
        const dueKeys = new Set(sharesOf(draft).map((share) => share.dueKey));
        const map = ex.installmentFunding ?? {};
        const installmentFunding: Record<string, TripExpenseFundingSource> = {};
        for (const [key, source] of Object.entries(map)) {
            if (dueKeys.has(key)) installmentFunding[key] = source;
        }
        const next: TripExpense = {
            ...ex,
            installments: n,
            installmentFunding,
            fundingConfirmed: false
        };
        const allCofrinho = paidFromCofrinhoFromExplicitMap(next);
        return {
            ...next,
            ...unanimousFundingSourceFromMap(next),
            paidFromCofrinho: allCofrinho,
            paid_from_cofrinho: allCofrinho
        };
    }

    function applySpentOnChange(spentOn: string): TripExpense {
        const n = installmentCount(ex);
        if (n <= 1) {
            return { ...ex, spentOn };
        }
        const oldShares = sharesOf(ex);
        const draft = { ...ex, spentOn };
        const newShares = sharesOf(draft);
        const map = ex.installmentFunding ?? {};
        const installmentFunding: Record<string, TripExpenseFundingSource> = {};
        for (let i = 0; i < oldShares.length && i < newShares.length; i += 1) {
            const source = map[oldShares[i].dueKey];
            if (source != null) {
                installmentFunding[newShares[i].dueKey] = source;
            }
        }
        const next: TripExpense = {
            ...draft,
            installmentFunding,
            fundingConfirmed: false
        };
        const allCofrinho = paidFromCofrinhoFromExplicitMap(next);
        return {
            ...next,
            ...unanimousFundingSourceFromMap(next),
            paidFromCofrinho: allCofrinho,
            paid_from_cofrinho: allCofrinho
        };
    }

    function paidFromCofrinhoFromExplicitMap(expense: TripExpense): boolean {
        const map = expense.installmentFunding ?? {};
        const shares = sharesOf(expense);
        return (
            shares.length > 0 && shares.every((share) => map[share.dueKey] === 'cofrinho')
        );
    }

    function unanimousFundingSourceFromMap(expense: TripExpense): Partial<TripExpense> {
        const map = expense.installmentFunding ?? {};
        const shares = sharesOf(expense);
        if (shares.length === 0) {
            return {};
        }
        const explicit = shares.map((share) => map[share.dueKey]);
        if (!explicit.every((source) => source != null)) {
            return {};
        }
        const single = explicit[0]!;
        if (explicit.every((source) => source === single)) {
            return { fundingSource: single };
        }
        return {};
    }

    const fromCofrinho = expensePaidFromCofrinho(ex);

    const payLabel =
        payMethod === 'credit_card' ? (installments > 1 ? `Cartão ${installments}x` : 'Cartão') : 'Pix';

    const parcelHint =
        payMethod === 'credit_card' && installments > 1 && amount > 0
            ? `${installments}x de ${formatBRL(parcela)}`
            : null;

    function handleCancel() {
        if (amount <= 0 && !title) onDelete();
        else onEndEdit();
    }

    const fundingSuggested = suggestedFunding(ex);
    const selectedFundingSource = ex.fundingSource ?? fundingSuggested.fundingSource;
    const fundingConfirmed =
        ex.fundingConfirmed === true ||
        (fundingSuggested.fundingConfirmed && ex.fundingConfirmed !== false);
    const installmentShareRows = installments > 1 ? sharesOf(ex) : [];

    function selectFundingSource(source: TripExpenseFundingSource) {
        onChange({
            ...ex,
            fundingSource: source,
            fundingConfirmed: false,
            paidFromCofrinho: false,
            paid_from_cofrinho: false
        });
    }

    function confirmFundingSource() {
        const source = ex.fundingSource ?? fundingSuggested.fundingSource;
        if (source === 'cofrinho') {
            onChange({
                ...ex,
                fundingSource: 'cofrinho',
                fundingConfirmed: true,
                paidFromCofrinho: true,
                paid_from_cofrinho: true
            });
            return;
        }
        onChange({
            ...ex,
            fundingSource: source,
            fundingConfirmed: true,
            paidFromCofrinho: false,
            paid_from_cofrinho: false
        });
    }

    function setInstallmentFundingSource(dueKey: string, source: TripExpenseFundingSource) {
        const next: TripExpense = {
            ...ex,
            fundingConfirmed: false,
            installmentFunding: {
                ...(ex.installmentFunding ?? {}),
                [dueKey]: source
            }
        };
        const allCofrinho = paidFromCofrinhoFromExplicitMap(next);
        onChange({
            ...next,
            ...unanimousFundingSourceFromMap(next),
            paidFromCofrinho: allCofrinho,
            paid_from_cofrinho: allCofrinho
        });
    }

    if (layout === 'table' && !isEditing) {
        return (
            <li className="orc-ledger-table__row orc-ledger-table__row--expense" role="row">
                <button
                    type="button"
                    className="orc-ledger-table__cell orc-ledger-table__cell--name orc-ledger-table__cell--hit"
                    role="cell"
                    onClick={onStartEdit}
                    aria-label={`Editar ${title || 'lançamento'}`}
                >
                    <span className={`orc-ledger-table__exp-title${title ? '' : ' is-empty'}`}>
                        {title || 'Sem nome'}
                    </span>
                    {destName ? <span className="orc-ledger-table__exp-sub">{destName}</span> : null}
                </button>
                <span className="orc-ledger-table__cell" role="cell">
                    {catLabel}
                </span>
                <span className="orc-ledger-table__cell" role="cell">
                    {payLabel}
                    {fromCofrinho ? ' · Cofrinho' : null}
                    {parcelHint ? ` (${parcelHint})` : null}
                </span>
                <span className="orc-ledger-table__cell orc-ledger-table__cell--num" role="cell">
                    {formatOrcamentoLedgerDate(ex.spentOn)}
                </span>
                <span
                    className="orc-ledger-table__cell orc-ledger-table__cell--num orc-ledger-table__cell--accent"
                    role="cell"
                >
                    <strong>{formatBRL(amount)}</strong>
                </span>
                <span className="orc-ledger-table__cell orc-ledger-table__cell--muted" role="cell">
                    {author?.name ?? '—'}
                </span>
                <span className="orc-ledger-table__cell orc-ledger-table__cell--actions" role="cell">
                    <button
                        type="button"
                        className="orc-ledger-table__action"
                        aria-label={`Editar ${title || 'lançamento'}`}
                        onClick={onStartEdit}
                    >
                        <MaterialIcon name="edit" variant="app" opticalSize={16} />
                    </button>
                    <button
                        type="button"
                        className="orc-ledger-table__action orc-ledger-table__action--delete"
                        aria-label="Excluir lançamento"
                        onClick={onDelete}
                    >
                        <DeleteIcon size="sm" />
                    </button>
                </span>
            </li>
        );
    }

    if (!isEditing) {
        return (
            <li className="orc-exp-view">
                <button type="button" className="orc-exp-view__hit" onClick={onStartEdit} aria-label={`Editar ${title || 'lançamento'}`}>
                    <div className="orc-exp-view__main">
                        <div className="orc-exp-view__copy">
                            <span className={`orc-exp-view__title${title ? '' : ' is-empty'}`}>
                                {title || 'Sem nome'}
                            </span>
                            <span className="orc-exp-view__meta">
                                <span className="orc-exp-view__chips" aria-label="Categoria e pagamento">
                                    <span className="orc-exp-view__chip orc-exp-view__chip--cat">{catLabel}</span>
                                    <span
                                        className={`orc-exp-view__chip orc-exp-view__chip--pay orc-exp-view__chip--pay-${payMethod}`}
                                    >
                                        {payLabel}
                                    </span>
                                    {fromCofrinho ? (
                                        <span className="orc-exp-view__chip orc-exp-view__chip--cofrinho">Cofrinho</span>
                                    ) : null}
                                </span>
                                <span className="orc-exp-view__date">{formatOrcamentoLedgerDate(ex.spentOn)}</span>
                                {destName ? <span className="orc-exp-view__dest">{destName}</span> : null}
                            </span>
                        </div>
                        <span className="orc-exp-view__aside">
                            <strong className="orc-exp-view__amount">{formatBRL(amount)}</strong>
                            <span className="orc-exp-view__aside-foot">
                                {author?.name ? (
                                    <span className="orcamento-author" title={`Lançado por ${author.name}`}>
                                        {author.name}
                                    </span>
                                ) : null}
                                <MaterialIcon className="orc-exp-view__chev" name="edit" variant="app" opticalSize={16} aria-hidden />
                            </span>
                        </span>
                    </div>
                </button>
                <button
                    type="button"
                    className="orc-exp-view__del"
                    aria-label="Excluir lançamento"
                    onClick={(e) => {
                        e.stopPropagation();
                        onDelete();
                    }}
                >
                    <DeleteIcon size="sm" />
                </button>
            </li>
        );
    }

    const editShell = (
        <>
            <header className="orc-exp-edit__head">
                <span className="orc-exp-edit__head-title">Editando lançamento</span>
            </header>

            <div className="orc-exp-edit__body">
                <div className="orc-exp-edit__row orc-exp-edit__row--main">
                    <label className="orc-exp-edit__field orc-exp-edit__field--desc">
                        <span className="orc-exp-edit__field-label">Descrição</span>
                        <input
                            className="orc-exp-edit__input"
                            value={expenseDescriptionValue(ex)}
                            placeholder="Nome do gasto"
                            onChange={(e) => onChange({ ...ex, description: e.target.value })}
                            autoFocus
                        />
                    </label>
                    <label className="orc-exp-edit__field orc-exp-edit__field--amount">
                        <span className="orc-exp-edit__field-label">Valor</span>
                        <ExpenseAmountField amount={amount} onCommit={(n) => onChange({ ...ex, amount: n })} />
                    </label>
                    <label className="orc-exp-edit__field orc-exp-edit__field--date">
                        <span className="orc-exp-edit__field-label">Data</span>
                        <ExpenseDateField
                            value={ex.spentOn}
                            onChange={(spentOn) => onChange(applySpentOnChange(spentOn))}
                        />
                    </label>
                </div>

                <div className="orc-exp-edit__row orc-exp-edit__row--meta">
                    <label className="orc-exp-edit__field">
                        <span className="orc-exp-edit__field-label">Categoria</span>
                        <select
                            className="orc-exp-edit__input"
                            value={expenseCategorySelectValue(ex)}
                            onChange={(e) => {
                                const v = e.target.value;
                                if (v.startsWith('custom:')) {
                                    onChange({
                                        ...ex,
                                        category: 'extras',
                                        customCategoryId: v.slice(7)
                                    });
                                } else {
                                    onChange({
                                        ...ex,
                                        category: v as OrcamentoCategoryId,
                                        customCategoryId: null
                                    });
                                }
                            }}
                        >
                            {(() => {
                                const visible = visibleBuiltinOrcamentoCategories(tripPayload);
                                const currentBuiltin = ex.customCategoryId ? null : ex.category ?? 'extras';
                                const extra =
                                    currentBuiltin &&
                                    !visible.some((c) => c.id === currentBuiltin) &&
                                    ORCAMENTO_CATEGORIES.some((c) => c.id === currentBuiltin)
                                        ? ORCAMENTO_CATEGORIES.find((c) => c.id === currentBuiltin)
                                        : null;
                                const options = extra ? [...visible, extra] : visible;
                                return options.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {orcamentoCategoryLabel(tripPayload, c.id, c.label)}
                                    </option>
                                ));
                            })()}
                            {(tripPayload?.budgetCustomCategories ?? tripPayload?.budget_custom_categories ?? [])
                                .length > 0 ? (
                                <optgroup label="Suas categorias">
                                    {(tripPayload?.budgetCustomCategories ?? tripPayload?.budget_custom_categories ?? []).map(
                                        (c) => (
                                            <option key={c.id} value={`custom:${c.id}`}>
                                                {c.label?.trim() || c.id}
                                            </option>
                                        )
                                    )}
                                </optgroup>
                            ) : null}
                        </select>
                    </label>
                    <label className="orc-exp-edit__field">
                        <span className="orc-exp-edit__field-label">Destino</span>
                        <select
                            className="orc-exp-edit__input"
                            value={ex.destinationId ?? ''}
                            onChange={(e) => onChange({ ...ex, destinationId: e.target.value || null })}
                        >
                            <option value="">Nenhum</option>
                            {destinations.map((d) => (
                                <option key={d.id} value={d.id}>
                                    {d.name}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>

                <div className="orc-exp-edit__row orc-exp-edit__row--pay">
                    <div className="orc-exp-edit__field orc-exp-edit__field--pay">
                        <span className="orc-exp-edit__field-label">Pagamento</span>
                        <div className="orc-exp-edit__pay-stack">
                            <div className="orc-exp-pay orc-exp-pay--inline" role="group" aria-label="Forma de pagamento">
                                <button
                                    type="button"
                                    className={`orc-exp-pay__opt orc-exp-pay__opt--pix${payMethod === 'pix' ? ' is-active' : ''}`}
                                    onClick={() => setPaymentMethod('pix')}
                                >
                                    <MaterialIcon name="payments" variant="app" opticalSize={14} aria-hidden />
                                    Pix
                                </button>
                                <button
                                    type="button"
                                    className={`orc-exp-pay__opt orc-exp-pay__opt--card${payMethod === 'credit_card' ? ' is-active' : ''}`}
                                    onClick={() => setPaymentMethod('credit_card')}
                                >
                                    <MaterialIcon name="credit_card" variant="app" opticalSize={14} aria-hidden />
                                    Cartão
                                </button>
                            </div>
                            <div className="orc-exp-edit__fund">
                                <span className="orc-exp-edit__field-label">Origem</span>
                                {installments > 1 ? (
                                    <div className="orc-exp-fund__shares">
                                        {installmentShareRows.map((share) => (
                                            <div key={share.dueKey} className="orc-exp-fund__share">
                                                <span className="orc-exp-fund__share-meta">
                                                    <span>{formatOrcamentoLedgerDate(share.dueKey)}</span>
                                                    <span>{formatBRL(share.amount)}</span>
                                                </span>
                                                <FundingSourcePicker
                                                    selected={share.source}
                                                    onSelect={(source) =>
                                                        setInstallmentFundingSource(share.dueKey, source)
                                                    }
                                                    groupLabel={`Origem em ${formatOrcamentoLedgerDate(share.dueKey)}`}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <>
                                        <div className="orc-exp-fund__bar">
                                            <FundingSourcePicker
                                                selected={selectedFundingSource}
                                                onSelect={selectFundingSource}
                                                groupLabel="Origem do valor"
                                            />
                                            <button
                                                type="button"
                                                className="orc-exp-fund__confirm"
                                                onClick={confirmFundingSource}
                                                disabled={fundingConfirmed}
                                            >
                                                Confirmar origem
                                            </button>
                                        </div>
                                        {!fundingConfirmed ? (
                                            <p className="orc-exp-edit__pay-hint is-warn orc-exp-fund__hint">
                                                Confirme a origem para tirar este valor da meta
                                            </p>
                                        ) : null}
                                    </>
                                )}
                            </div>
                            {payMethod === 'pix' ? (
                                <div className="orc-exp-edit__inst">
                                    <label className="orc-exp-edit__inst-label orc-exp-edit__inst-label--card">
                                        <span>Conta</span>
                                        <select
                                            className="orc-exp-edit__input orc-exp-edit__input--card"
                                            value={accountId}
                                            onChange={(e) =>
                                                onChange({
                                                    ...ex,
                                                    accountId: e.target.value || null,
                                                    account_id: e.target.value || null
                                                })
                                            }
                                            aria-label="Conta para Pix"
                                            aria-invalid={!accountId && amount > 0 ? true : undefined}
                                        >
                                            <option value="">Selecione…</option>
                                            {bankAccounts.map((a) => (
                                                <option key={a.id} value={a.id}>
                                                    {a.name}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    {bankAccounts.length === 0 ? (
                                        <p className="orc-exp-edit__pay-hint">
                                            Nenhuma conta corrente/poupança na Carteira.{' '}
                                            <Link className="orc-exp-edit__wallet-link" to="/dinheiro/carteira">
                                                Abrir Carteira
                                            </Link>
                                        </p>
                                    ) : !accountId && amount > 0 ? (
                                        <p className="orc-exp-edit__pay-hint is-warn">
                                            Escolha a conta para espelhar nas Saídas.
                                        </p>
                                    ) : null}
                                </div>
                            ) : null}
                            {payMethod === 'credit_card' ? (
                                <div className="orc-exp-edit__inst">
                                    <label className="orc-exp-edit__inst-label orc-exp-edit__inst-label--card">
                                        <span>Cartão</span>
                                        <select
                                            className="orc-exp-edit__input orc-exp-edit__input--card"
                                            value={accountId}
                                            onChange={(e) => {
                                                const nextId = e.target.value || null;
                                                const nextCard =
                                                    creditAccounts.find((account) => account.id === nextId) ?? null;
                                                onChange(
                                                    rekeyInstallmentFunding(
                                                        ex,
                                                        {
                                                            ...ex,
                                                            accountId: nextId,
                                                            account_id: nextId
                                                        },
                                                        nextCard
                                                    )
                                                );
                                            }}
                                            aria-label="Cartão de crédito"
                                            aria-invalid={!accountId && amount > 0 ? true : undefined}
                                        >
                                            <option value="">Selecione…</option>
                                            {creditAccounts.map((a) => (
                                                <option key={a.id} value={a.id}>
                                                    {a.name}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    {creditAccounts.length === 0 ? (
                                        <p className="orc-exp-edit__pay-hint">
                                            Nenhum cartão na Carteira.{' '}
                                            <Link className="orc-exp-edit__wallet-link" to="/dinheiro/carteira">
                                                Abrir Carteira
                                            </Link>
                                        </p>
                                    ) : !accountId && amount > 0 ? (
                                        <p className="orc-exp-edit__pay-hint is-warn">
                                            Escolha o cartão para espelhar no Dinheiro.
                                        </p>
                                    ) : null}
                                    <label className="orc-exp-edit__inst-label">
                                        <span>Parcelas</span>
                                        <ExpenseInstallmentsField
                                            installments={installments}
                                            onCommit={(n) => {
                                                if (n !== installments) {
                                                    onChange(pruneInstallmentFundingForCount(n));
                                                }
                                            }}
                                        />
                                    </label>
                                    {parcelHint ? <span className="orc-exp-edit__pay-hint">{parcelHint}</span> : null}
                                </div>
                            ) : null}
                        </div>
                    </div>
                </div>
            </div>

            <footer className="orc-exp-edit__foot">
                <button type="button" className="orc-exp-edit__cancel" onClick={handleCancel}>
                    {amount <= 0 && !title ? 'Descartar' : 'Cancelar'}
                </button>
                <button
                    type="button"
                    className="orc-exp-edit__done"
                    onClick={() => {
                        const amountEl = cardRef.current?.querySelector<HTMLInputElement>(
                            '.orc-exp-edit__input--amount'
                        );
                        amountEl?.blur();
                        if (document.activeElement instanceof HTMLElement) {
                            document.activeElement.blur();
                        }
                        window.setTimeout(() => onEndEdit(), 0);
                    }}
                >
                    <MaterialIcon name="check" variant="app" opticalSize={16} />
                    Concluir
                </button>
            </footer>
        </>
    );

    if (layout === 'table') {
        return (
            <li ref={cardRef} className="orc-ledger-table__row orc-ledger-table__row--expense-edit" role="row">
                <div className="orc-ledger-table__edit-fill orc-exp-card orc-exp-card--edit">{editShell}</div>
            </li>
        );
    }

    return (
        <li ref={cardRef} className="orc-exp-card orc-exp-card--edit">
            {editShell}
        </li>
    );
}