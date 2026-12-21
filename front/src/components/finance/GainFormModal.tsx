import { type FormEvent, useEffect, useMemo, useState } from 'react';
import type { Account, Movement } from '../../lib/types/finance';
import { useCategories } from '../../hooks/useCategories';
import {
    CategoriesCatalogScope,
    CategoryCatalogSelect,
    SubcategoryCatalogSelect
} from './categories';
import { sortedBankAccounts } from '../../lib/accounts';
import { ambiguousAccountNameKeys, accountSelectDisplayName } from '../../lib/accountSelectOptions';
import { MaterialIcon } from '../icons/MaterialIcon';
import { DialogForm, DialogFrame } from '../ui/dialog';
import {
    FormActions,
    FormAlert,
    FormDatePicker,
    FormField,
    FormGrid,
    FormInput,
    FormSelect
} from '../ui/form';
import {
    createGain,
    movementFromFormDate,
    updateGain,
    type GainFormPayload
} from '../../frentes/dinheiro/api/movements';
import { FinanceApiError } from '../../lib/http';
import { defaultCivilYear, defaultMovementFormDate, defaultPeriod } from '../../lib/period';
import { isProjectedGainRow } from '@motor/dinheiro/gain-list-period.js';
import {
    gainAllowsRecurrenceEditScope,
    gainContentFingerprint,
    gainLegacySeriesFingerprint
} from '@motor/dinheiro/gain-recurrence-siblings.js';
import { MovementRecurrenceEditScope, type RecurrenceEditScope } from './MovementRecurrenceEditScope';

function resolveCreateSeedRecurrenceGroupId(seed: Movement | null | undefined, peers: Movement[]): string | null {
    const fromSeed = String(seed?.recurrenceGroupId ?? '').trim();
    if (fromSeed) return fromSeed;
    if (!seed) return null;
    const legacy = gainLegacySeriesFingerprint(seed);
    const content = gainContentFingerprint(seed);
    for (const row of peers) {
        const gid = String(row?.recurrenceGroupId ?? '').trim();
        if (!gid) continue;
        if (legacy && gainLegacySeriesFingerprint(row) === legacy) return gid;
        if (content && gainContentFingerprint(row) === content) return gid;
    }
    return null;
}

type Props = {
    open: boolean;
    editing: Movement | null;
    /** Novo lançamento preenchido (ex.: linha prevista do mês). */
    createSeed?: Movement | null;
    accounts: Account[];
    allGains?: Movement[];
    onClose: () => void | Promise<void>;
    onSaved: () => void | Promise<void>;
    period?: string;
    civilYear?: number;
};

export function GainFormModal({
    open,
    editing,
    createSeed = null,
    accounts,
    allGains = [],
    onClose,
    onSaved,
    period = defaultPeriod(),
    civilYear = defaultCivilYear()
}: Props) {
    const { categories, refresh: refreshCategories } = useCategories('gain');
    const [description, setDescription] = useState('');
    const [amount, setAmount] = useState('');
    const [accountId, setAccountId] = useState('');
    const [category, setCategory] = useState('');
    const [subcategory, setSubcategory] = useState('');
    const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
    const [isPaid, setIsPaid] = useState(true);
    const [recurring, setRecurring] = useState(false);
    const [recurrenceEditScope, setRecurrenceEditScope] = useState<RecurrenceEditScope>('one');
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const seriesAnchor = editing ?? createSeed;
    const showRecurrenceEditScope = useMemo(
        () => gainAllowsRecurrenceEditScope(seriesAnchor, allGains),
        [seriesAnchor, allGains]
    );
    useEffect(() => {
        if (!open) return;
        setError(null);
        if (createSeed && isProjectedGainRow(createSeed) && gainAllowsRecurrenceEditScope(createSeed, allGains)) {
            setRecurrenceEditScope('future');
        } else {
            setRecurrenceEditScope('one');
        }
        if (editing) {
            setDescription(editing.description ?? '');
            setAmount(String(editing.amount ?? ''));
            setAccountId(editing.accountId ?? '');
            setCategory(editing.category ?? '');
            setSubcategory(editing.subcategory ?? '');
            setDate(movementFromFormDate(editing));
            setIsPaid(editing.isPaid !== false);
            setRecurring(false);
        } else if (createSeed) {
            setDescription(createSeed.description ?? '');
            setAmount(String(createSeed.amount ?? ''));
            setAccountId(createSeed.accountId ?? '');
            setCategory(createSeed.category ?? '');
            setSubcategory(createSeed.subcategory ?? '');
            setDate(movementFromFormDate(createSeed));
            setIsPaid(createSeed.isPaid !== false);
            setRecurring(false);
        } else {
            setDescription('');
            setAmount('');
            const banks = sortedBankAccounts(accounts);
            setAccountId(banks[0]?.id ?? '');
            setCategory('');
            setSubcategory('');
            setDate(defaultMovementFormDate(period, civilYear));
            setIsPaid(true);
            setRecurring(false);
        }
    }, [open, editing, createSeed, accounts, period, civilYear, allGains]);

    const bankOptions = useMemo(() => {
        const banks = sortedBankAccounts(accounts);
        const ambiguous = ambiguousAccountNameKeys(banks);
        return banks.map((a) => ({ id: a.id, label: accountSelectDisplayName(a, ambiguous) }));
    }, [accounts]);

    async function onSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const payload: GainFormPayload = {
            description: description.trim(),
            amount: parseFloat(amount),
            accountId,
            category,
            subcategory: subcategory || null,
            date,
            isPaid,
            isRecurring: !editing && !createSeed && recurring,
            ...(showRecurrenceEditScope && (editing || createSeed) ? { recurrenceEditScope } : {}),
            ...(() => {
                if (editing) return {};
                const gid = resolveCreateSeedRecurrenceGroupId(createSeed, allGains);
                return gid ? { recurrenceGroupId: gid } : {};
            })()
        };
        if (!payload.description || !payload.category || !payload.accountId) {
            setError('Preencha descrição, categoria e conta.');
            return;
        }
        if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
            setError('Valor inválido.');
            return;
        }
        setSaving(true);
        setError(null);
        try {
            if (editing) {
                await updateGain(editing.id, payload, { revision: editing.revision });
            } else {
                const created = (await createGain(payload)) as Movement | { id?: string };
                const createdId = created && 'id' in created ? created.id : undefined;
                if (
                    createSeed &&
                    showRecurrenceEditScope &&
                    recurrenceEditScope !== 'one' &&
                    createdId
                ) {
                    await updateGain(String(createdId), payload);
                }
            }
            await onSaved();
            onClose();
        } catch (err) {
            if (err instanceof FinanceApiError && err.isStaleRevision) {
                setError(err.message);
                try {
                    await onSaved();
                } catch {
                    /* lista já recarregada pelo pai, se suportado */
                }
            } else {
                setError(err instanceof Error ? err.message : 'Erro ao salvar');
            }
        } finally {
            setSaving(false);
        }
    }

    return (
        <DialogFrame
            id="gain-modal"
            open={open}
            title={editing ? 'Editar entrada' : createSeed ? 'Registrar entrada' : 'Nova entrada'}
            onClose={onClose}
            size="md"
            panelClassName="expense-form-modal__panel"
        >
            <CategoriesCatalogScope kind="gain" onRefresh={refreshCategories}>
            <DialogForm className="ui-form expense-form-modal" onSubmit={(e) => void onSubmit(e)}>
                <FormAlert message={error} />
                <FormGrid columns={2}>
                    <CategoryCatalogSelect
                        id="gain-category-select"
                        value={category}
                        categories={categories}
                        required
                        onChange={(v) => {
                            setCategory(v);
                            setSubcategory('');
                        }}
                    />
                    <SubcategoryCatalogSelect
                        id="gain-subcategory-select"
                        parentCategoryName={category}
                        value={subcategory}
                        categories={categories}
                        onChange={setSubcategory}
                    />
                </FormGrid>
                <FormField id="gain-description" label="Descrição">
                    <FormInput
                        id="gain-description"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        required
                        autoComplete="off"
                    />
                </FormField>
                <FormGrid columns={2}>
                    <FormField id="gain-amount" label="Valor">
                        <FormInput
                            id="gain-amount"
                            type="number"
                            step="0.01"
                            min="0"
                            inputMode="decimal"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            required
                        />
                    </FormField>
                    <FormField id="gain-account" label="Conta">
                        <FormSelect id="gain-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
                            <option value="">Selecione…</option>
                            {bankOptions.map((a) => (
                                <option key={a.id} value={a.id}>
                                    {a.label}
                                </option>
                            ))}
                        </FormSelect>
                    </FormField>
                </FormGrid>
                <FormField id="gain-date" label="Data">
                    <FormDatePicker id="gain-date" value={date} onChange={setDate} required placeholder="Data da entrada" />
                </FormField>
                <FormField id="gain-flags" label="Opções">
                    <div className="expense-form-modal__chips">
                        <button
                            type="button"
                            className={`expense-form-modal__chip${isPaid ? ' is-on' : ''}`}
                            aria-pressed={isPaid}
                            onClick={() => setIsPaid((v) => !v)}
                            title="Entrada já caiu na conta"
                        >
                            <MaterialIcon name="account_balance_wallet" variant="app" opticalSize={17} aria-hidden />
                            Já recebi
                        </button>
                        {!editing && !showRecurrenceEditScope ? (
                            <button
                                type="button"
                                className={`expense-form-modal__chip${recurring ? ' is-on' : ''}`}
                                aria-pressed={recurring}
                                onClick={() => setRecurring((v) => !v)}
                                title="Um lançamento por mês até dezembro"
                            >
                                <MaterialIcon name="event_repeat" variant="app" opticalSize={17} aria-hidden />
                                Recorrente mensal
                            </button>
                        ) : showRecurrenceEditScope ? (
                            <span
                                className="expense-form-modal__chip is-on expense-form-modal__chip--static"
                                title="Parte de uma série mensal"
                            >
                                <MaterialIcon name="event_repeat" variant="app" opticalSize={17} aria-hidden />
                                Série mensal
                            </span>
                        ) : null}
                    </div>
                </FormField>

                {(editing || createSeed) && showRecurrenceEditScope ? (
                    <MovementRecurrenceEditScope
                        movementKind="gain"
                        value={recurrenceEditScope}
                        onChange={setRecurrenceEditScope}
                    />
                ) : null}

                <FormActions onCancel={onClose} busy={saving} />
            </DialogForm>
            </CategoriesCatalogScope>
        </DialogFrame>
    );
}