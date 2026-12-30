import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
    cardInstallmentAmount,
    installmentCount,
    normalizePaymentMethod
} from '@motor/viagens/trip-expense-payment.js';
import { expenseLaunchView, installmentShares, rekeyInstallmentFunding } from '@motor/viagens/trip-budget-flow.js';
import {
    ExpenseOriginEditor,
    confirmedOriginChanged,
    draftFromExpense,
    originDraftDirty,
    originMetaPreview,
    previewOriginExpense,
    type OriginDraft
} from './ExpenseOriginEditor';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { DeleteIcon } from '../../../../components/icons/DeleteIcon';
import type {
    TripDestination,
    TripExpense,
    TripExpensePaymentMethod,
    TripFinanceMovementLine,
    TripPayload
} from '../../types';
import { formatBRL } from '../../utils/map-utils';
import { formatOrcamentoLedgerDate } from '../../utils/trip-dates';
import { ExpenseDateField } from './ExpenseDateField';
import { useNarrowViewport } from './useNarrowViewport';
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
    creditAccountsLoading?: boolean;
    /** Ciclo do cartão desta despesa (linha do Dinheiro ou cartão já carregado). */
    cardAccount?: {
        id?: string | null;
        closeDay?: number | null;
        dueDay?: number | null;
        closingDay?: number | null;
        dueDate?: number | null;
    } | null;
    bankAccounts?: TripBankAccountOption[];
    financeLine?: TripFinanceMovementLine | null;
    layout?: 'cards' | 'table';
    isEditing: boolean;
    onStartEdit: () => void;
    onEndEdit: () => void;
    onChange: (e: TripExpense) => void;
    onDelete: () => void;
    onCancel?: () => void;
    onSaveOrigin?: (e: TripExpense) => void | Promise<void>;
    originSaveError?: string | null;
    originSaving?: boolean;
    currentMeta?: number;
    tripPayload?: TripPayload | null;
    author?: { id: string; name: string } | null;
};

export function ExpenseRow({
    ex,
    destinations,
    creditAccounts,
    creditAccountsLoading = false,
    cardAccount = null,
    bankAccounts = [],
    financeLine = null,
    layout = 'cards',
    isEditing,
    onStartEdit,
    onEndEdit,
    onChange,
    onDelete,
    onCancel,
    onSaveOrigin,
    originSaveError = null,
    originSaving = false,
    currentMeta = 0,
    tripPayload = null,
    author = null
}: Props) {
    const cardRef = useRef<HTMLElement | null>(null);
    const latestExpense = useRef(ex);
    latestExpense.current = ex;
    const narrow = useNarrowViewport();
    const payMethod = normalizePaymentMethod(ex.paymentMethod ?? ex.payment_method);
    const accountId = ex.accountId ?? ex.account_id ?? '';
    const installments = installmentCount(ex);
    const parcela = cardInstallmentAmount(ex);
    const linkedCardFallback =
        accountId && !creditAccounts.some((account) => account.id === accountId)
            ? {
                  id: accountId,
                  name: 'Cartão já vinculado',
                  closeDay: cardAccount?.closeDay ?? cardAccount?.closingDay ?? financeLine?.account?.closeDay ?? null,
                  dueDay: cardAccount?.dueDay ?? cardAccount?.dueDate ?? financeLine?.account?.dueDay ?? null
              }
            : null;
    const cardOptions = linkedCardFallback ? [...creditAccounts, linkedCardFallback] : creditAccounts;

    function rekeyExpenseFunding(
        expense: TripExpense,
        next: TripExpense,
        nextCard: Props['cardAccount']
    ): TripExpense {
        if (installmentCount(expense) <= 1) return next;
        return {
            ...next,
            installmentFunding: rekeyInstallmentFunding(expense, next, cardAccount, nextCard)
        };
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
        const { installmentFunding: _drop, ...rest } = ex;
        onChange({
            ...rest,
            paymentMethod: method,
            payment_method: method,
            installments: 1,
            accountId: null,
            account_id: null
        });
    }

    function pruneInstallmentFundingForCount(n: number): TripExpense {
        if (n <= 1) {
            const { installmentFunding: _drop, ...rest } = ex;
            return { ...rest, installments: n };
        }
        const next = { ...ex, installments: n };
        return {
            ...next,
            installmentFunding: rekeyInstallmentFunding(ex, next, cardAccount, cardAccount)
        };
    }

    function applySpentOnChange(spentOn: string): TripExpense {
        const n = installmentCount(ex);
        if (n <= 1) {
            return { ...ex, spentOn };
        }
        const next = { ...ex, spentOn };
        return {
            ...next,
            installmentFunding: rekeyInstallmentFunding(ex, next, cardAccount, cardAccount)
        };
    }

    const launchView = expenseLaunchView(ex, cardAccount, financeLine);
    const confirmedSources = [
        ...new Set(
            (installmentShares(ex, cardAccount) as { confirmed: boolean; source: string }[])
                .filter((share) => share.confirmed)
                .map((share) => share.source)
        )
    ];
    const originLabel = confirmedSources.length > 1 ? 'Origens mistas' : launchView.originLabel;

    const payLabel =
        payMethod === 'credit_card' ? (installments > 1 ? `Cartão ${installments}x` : 'Cartão') : 'Pix';

    const parcelHint =
        payMethod === 'credit_card' && installments > 1 && amount > 0
            ? `${installments}x de ${formatBRL(parcela)}`
            : 'À vista';

    function handleCancel() {
        if (amount <= 0 && !title) onDelete();
        else if (onCancel) onCancel();
        else onEndEdit();
    }

    async function saveLaunch(forceConfirmedChange: boolean) {
        const amountEl = cardRef.current?.querySelector<HTMLInputElement>('.orc-exp-edit__input--amount');
        amountEl?.blur();
        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
        await new Promise((resolve) => window.setTimeout(resolve, 0));
        const current = latestExpense.current;
        const dirty = originDraftDirty(current, cardAccount, originDraft);
        if (dirty && confirmedOriginChanged(current, cardAccount, originDraft) && !forceConfirmedChange) {
            setOriginConfirmOpen(true);
            return;
        }
        setOriginBusy(true);
        setOriginLocalError(null);
        try {
            if (dirty) {
                const next = previewOriginExpense(current, cardAccount, originDraft);
                if (onSaveOrigin) await onSaveOrigin(next);
                else onChange(next);
            }
            onEndEdit();
        } catch (error) {
            setOriginLocalError(error instanceof Error ? error.message : 'Não foi possível salvar o lançamento.');
        } finally {
            setOriginBusy(false);
        }
    }

    const [originDraft, setOriginDraft] = useState<OriginDraft>(() => draftFromExpense(ex, cardAccount));
    const [originConfirmOpen, setOriginConfirmOpen] = useState(false);
    const [originBusy, setOriginBusy] = useState(false);
    const [originLocalError, setOriginLocalError] = useState<string | null>(null);

    useEffect(() => {
        if (!isEditing) return;
        setOriginDraft(draftFromExpense(ex, cardAccount));
        setOriginConfirmOpen(false);
        setOriginBusy(false);
        setOriginLocalError(null);
    }, [isEditing, ex.id, installments, ex.spentOn, accountId]);

    useEffect(() => {
        if (!isEditing || layout !== 'table') return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            if (amount <= 0 && !title) onDelete();
            else if (onCancel) onCancel();
            else onEndEdit();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isEditing, layout, amount, title, onCancel, onDelete, onEndEdit]);

    useEffect(() => {
        if (!isEditing || layout !== 'table') return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = previous;
        };
    }, [isEditing, layout]);

    const tableView = (
        <li
            className={`orc-ledger-table__row orc-ledger-table__row--expense${isEditing ? ' is-editing' : ''}`}
            role="row"
        >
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
            </span>
            <span
                className={`orc-ledger-table__cell${launchView.pending ? ' orc-ledger-table__cell--pending' : ''}`}
                role="cell"
            >
                {originLabel}
            </span>
            <span className="orc-ledger-table__cell" role="cell">
                {launchView.confirmationLabel}
            </span>
            <span className="orc-ledger-table__cell" role="cell">
                {parcelHint}
            </span>
            <span className="orc-ledger-table__cell" role="cell">
                {launchView.financeLabel}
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

    if (layout === 'table' && !isEditing) {
        return tableView;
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
                                    <span
                                        className={`orc-exp-view__chip${launchView.pending ? ' orc-exp-view__chip--pending' : ' orc-exp-view__chip--cofrinho'}`}
                                    >
                                        {originLabel}
                                    </span>
                                    <span className="orc-exp-view__chip">{launchView.confirmationLabel}</span>
                                    <span className="orc-exp-view__chip">{launchView.financeLabel}</span>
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
                <span className="orc-exp-edit__head-title" id={`orc-exp-edit-title-${ex.id}`}>
                    {amount <= 0 && !title ? 'Novo lançamento' : 'Editando lançamento'}
                </span>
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
                    <div className="orc-exp-edit__field orc-exp-edit__fund">
                        <span className="orc-exp-edit__field-label">Origem</span>
                        <ExpenseOriginEditor
                            expense={ex}
                            cardAccount={cardAccount}
                            currentMeta={currentMeta}
                            draft={originDraft}
                            onDraftChange={(next) => {
                                setOriginDraft(next);
                                setOriginConfirmOpen(false);
                                setOriginLocalError(null);
                            }}
                        />
                    </div>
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
                    <div
                        className={`orc-exp-edit__pay-stack${payMethod === 'credit_card' ? ' is-card' : ' is-pix'}`}
                    >
                        <div className="orc-exp-edit__field orc-exp-edit__field--method">
                            <span className="orc-exp-edit__field-label">Pagamento</span>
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
                        </div>
                        {payMethod === 'pix' ? (
                            <label className="orc-exp-edit__field orc-exp-edit__field--account">
                                <span className="orc-exp-edit__field-label">Conta</span>
                                <select
                                    className="orc-exp-edit__input"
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
                            </label>
                        ) : (
                            <>
                                <label className="orc-exp-edit__field orc-exp-edit__field--account">
                                    <span className="orc-exp-edit__field-label">Cartão</span>
                                    <select
                                        className="orc-exp-edit__input"
                                        value={accountId}
                                        onChange={(e) => {
                                            const nextId = e.target.value || null;
                                            const nextCard =
                                                cardOptions.find((account) => account.id === nextId) ?? null;
                                            onChange(
                                                rekeyExpenseFunding(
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
                                        {cardOptions.map((a) => (
                                            <option key={a.id} value={a.id}>
                                                {a.name}
                                            </option>
                                        ))}
                                    </select>
                                    {creditAccountsLoading ? (
                                        <p className="orc-exp-edit__pay-hint">Carregando cartões da Carteira…</p>
                                    ) : creditAccounts.length === 0 && accountId ? (
                                        <p className="orc-exp-edit__pay-hint">
                                            A Carteira não carregou os cartões. O vínculo atual foi preservado.
                                        </p>
                                    ) : creditAccounts.length === 0 ? (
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
                                </label>
                                <label className="orc-exp-edit__field orc-exp-edit__field--installments">
                                    <span className="orc-exp-edit__field-label">Parcelas</span>
                                    <div className="orc-exp-edit__installments">
                                        <ExpenseInstallmentsField
                                            installments={installments}
                                            onCommit={(n) => {
                                                if (n !== installments) {
                                                    onChange(pruneInstallmentFundingForCount(n));
                                                }
                                            }}
                                        />
                                        {parcelHint ? (
                                            <span className="orc-exp-edit__pay-hint">{parcelHint}</span>
                                        ) : null}
                                    </div>
                                </label>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {originConfirmOpen ? (
                <div className="orc-exp-fund-simple__confirm" role="alertdialog" aria-label="Confirmar alteração de origem">
                    <p>
                        Esta ação altera origens já confirmadas.
                        {originMetaPreview(ex, cardAccount, originDraft, currentMeta).changed
                            ? ` A meta passa de ${formatBRL(originMetaPreview(ex, cardAccount, originDraft, currentMeta).before)} para ${formatBRL(originMetaPreview(ex, cardAccount, originDraft, currentMeta).after)}.`
                            : ''}
                    </p>
                    <div className="orc-exp-fund-simple__confirm-actions">
                        <button
                            type="button"
                            className="orc-exp-edit__cancel"
                            onClick={() => setOriginConfirmOpen(false)}
                            disabled={originBusy}
                        >
                            Voltar
                        </button>
                        <button
                            type="button"
                            className="orc-exp-edit__done"
                            onClick={() => void saveLaunch(true)}
                            disabled={originBusy}
                        >
                            Confirmar e salvar
                        </button>
                    </div>
                </div>
            ) : null}
            {originSaveError || originLocalError ? (
                <p className="orc-exp-edit__pay-hint is-warn">{originSaveError || originLocalError}</p>
            ) : null}

            <footer className="orc-exp-edit__foot">
                <button type="button" className="orc-exp-edit__cancel" onClick={handleCancel} disabled={originBusy}>
                    {amount <= 0 && !title ? 'Descartar' : 'Cancelar'}
                </button>
                <button
                    type="button"
                    className="orc-exp-edit__done"
                    onClick={() => void saveLaunch(false)}
                    disabled={originBusy || originSaving}
                >
                    <MaterialIcon name="check" variant="app" opticalSize={16} />
                    {originBusy || originSaving ? 'Salvando…' : 'Salvar'}
                </button>
            </footer>
        </>
    );

    if (layout === 'table') {
        const popup = (
            <div
                className={`orc-pop-overlay ${narrow ? 'orc-exp-sheet' : 'orc-exp-dialog'}`}
                role="presentation"
                onClick={handleCancel}
            >
                <div
                    ref={(node) => {
                        cardRef.current = node;
                    }}
                    className={`orc-pop ${narrow ? 'orc-exp-sheet__panel' : 'orc-exp-dialog__panel'} orc-exp-card orc-exp-card--edit`}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={`orc-exp-edit-title-${ex.id}`}
                    onClick={(event) => event.stopPropagation()}
                >
                    {editShell}
                </div>
            </div>
        );
        const host = typeof document !== 'undefined' ? document.getElementById('viagens-page') : null;
        return (
            <>
                {tableView}
                {host ? createPortal(popup, host) : popup}
            </>
        );
    }

    return (
        <li
            ref={(node) => {
                cardRef.current = node;
            }}
            className="orc-exp-card orc-exp-card--edit"
        >
            {editShell}
        </li>
    );
}