import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
    Dialog,
    DialogBody,
    DialogForm,
    DialogPanel,
    DialogTitle
} from '../../../components/ui/dialog';
import type { Account } from '../../../lib/types/finance';
import { createGoal, updateGoal, type GoalPayload } from '../api/goals';
import { normalizeMetaGoalKind } from '../domain/goalKinds';
import { META_GOAL_ICON_DEFAULT, normalizeMetaGoalIcon } from '../domain/goalIcons';
import { META_QUADRANT_KEYS, META_QUADRANTS, normalizeMetaQuadrant } from '../domain/metaQuadrants';
import { META_STATUS_KEYS, META_STATUSES, normalizeMetaStatus } from '../domain/metaStatuses';
import { normalizeMetaGoal } from '../domain/metasDashboard';
import { META_QUARTERS, normalizeMetaQuarter } from '../domain/goalKinds';
import { normalizeMetaCategory } from '../domain/metaCategories';
import type { LifeGoal, MetaGoalKind, MetaQuadrant, MetaStatus } from '../types';
import { useMetasPilarCategories } from '../hooks/useMetasPilarCategories';
import { MetaCategoryChipPicker } from './MetaCategoryChipPicker';
import { MetaGoalIconPicker } from './MetaGoalIconPicker';
import { MetaGoalKindPicker } from './MetaGoalKindPicker';
import { MetaYearChip } from './MetaYearChip';

type Props = {
    open: boolean;
    goal: LifeGoal | null;
    defaultYear: number;
    yearOptions?: number[];
    accounts: Account[];
    onClose: () => void;
    onSaved: () => Promise<void>;
    onDelete?: () => void;
};

export function MetaFormModal({
    open,
    goal,
    defaultYear,
    yearOptions: yearOptionsProp,
    onClose,
    onSaved,
    onDelete
}: Props) {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [lifeCategory, setLifeCategory] = useState('pessoal');
    const pilarCategories = useMetasPilarCategories();
    const [goalYear, setGoalYear] = useState(defaultYear);
    const [goalKind, setGoalKind] = useState<MetaGoalKind>('fazer_algo');
    const [goalIcon, setGoalIcon] = useState(META_GOAL_ICON_DEFAULT);
    const [quadrant, setQuadrant] = useState<MetaQuadrant>('important');
    const [status, setStatus] = useState<MetaStatus>('planejada');
    const [progressPercent, setProgressPercent] = useState('0');
    const [quarter, setQuarter] = useState('');
    const [targetDeadline, setTargetDeadline] = useState('');
    const [advancedOpen, setAdvancedOpen] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const yearOptions = useMemo(() => {
        if (yearOptionsProp?.length) return yearOptionsProp;
        const y = new Date().getFullYear();
        return [y + 1, y, y - 1];
    }, [yearOptionsProp]);

    const canSubmit = name.trim().length > 0;

    useEffect(() => {
        if (!open) return;
        setError(null);
        if (goal) {
            const n = normalizeMetaGoal(goal);
            setName(goal.name);
            setDescription(goal.description ?? '');
            setLifeCategory(normalizeMetaCategory(n.lifeCategory));
            setGoalYear(n.goalYear ?? defaultYear);
            setGoalKind(normalizeMetaGoalKind(goal.goalKind) as MetaGoalKind);
            setGoalIcon(normalizeMetaGoalIcon(goal.goalIcon));
            setQuadrant(normalizeMetaQuadrant(n.quadrant) as MetaQuadrant);
            setStatus(normalizeMetaStatus(n.status) as MetaStatus);
            setProgressPercent(String(Math.round(n.progressPercent)));
            setQuarter(normalizeMetaQuarter(goal.quarter));
            setTargetDeadline(goal.targetDeadline ? String(goal.targetDeadline).slice(0, 10) : '');
            setAdvancedOpen(false);
        } else {
            setName('');
            setDescription('');
            const defaultPilar =
                pilarCategories.find((c) => c.slug === 'pessoal')?.slug ??
                pilarCategories[0]?.slug ??
                'pessoal';
            setLifeCategory(defaultPilar);
            setGoalYear(defaultYear);
            setGoalKind('fazer_algo');
            setGoalIcon(META_GOAL_ICON_DEFAULT);
            setQuadrant('important');
            setStatus('planejada');
            setProgressPercent('0');
            setQuarter('');
            setTargetDeadline('');
            setAdvancedOpen(false);
        }
    }, [goal, open, defaultYear, pilarCategories]);

    async function onSubmit(e: FormEvent) {
        e.preventDefault();
        setError(null);
        const trimmed = name.trim();
        if (!trimmed) {
            setError('Informe um nome para a meta.');
            return;
        }
        const progress = parseFloat(progressPercent.replace(',', '.'));
        if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
            setError('Progresso deve ser entre 0 e 100%.');
            return;
        }

        const payload: GoalPayload = {
            name: trimmed,
            targetAmount: 1,
            currentAmount: 0,
            lifeCategory,
            quadrant,
            status,
            progressPercent: progress,
            goalYear,
            linkedAccountIds: [],
            description: description.trim(),
            goalKind,
            goalIcon,
            quarter: quarter || undefined,
            targetDeadline: targetDeadline || null
        };

        setBusy(true);
        try {
            if (goal) await updateGoal(goal.id, payload);
            else await createGoal(payload);
            await onSaved();
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
        } finally {
            setBusy(false);
        }
    }

    const title = goal ? 'Editar meta' : 'Nova meta';
    const submitLabel = goal ? 'Salvar' : 'Criar';

    return (
        <Dialog open={open} onClose={onClose} id="meta-form-dialog">
            <DialogPanel size="md" className="meta-form-dialog ui-dialog__panel">
                <header className="meta-form-dialog__header">
                    <button type="button" className="meta-form-dialog__header-btn" onClick={onClose} disabled={busy}>
                        Cancelar
                    </button>
                    <DialogTitle>{title}</DialogTitle>
                    <button
                        type="submit"
                        form="meta-form"
                        className="meta-form-dialog__header-btn meta-form-dialog__header-btn--primary"
                        disabled={!canSubmit || busy}
                    >
                        {busy ? '…' : submitLabel}
                    </button>
                </header>
                <DialogBody>
                    <DialogForm id="meta-form" onSubmit={onSubmit} className="meta-form">
                        {error ? (
                            <p className="meta-form__alert" role="alert">
                                {error}
                            </p>
                        ) : null}
                        <div className="meta-form-field">
                            <label className="meta-form-field__label" htmlFor="meta-name">
                                Nome
                            </label>
                            <input
                                id="meta-name"
                                className="meta-form-input meta-form-input--title"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Ex: Virar sênior"
                                maxLength={120}
                                autoFocus
                            />
                        </div>
                        <div className="meta-form-field">
                            <label className="meta-form-field__label" htmlFor="meta-description">
                                Descrição
                            </label>
                            <textarea
                                id="meta-description"
                                className="meta-form-textarea"
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Opcional — contexto, motivo, detalhes…"
                                rows={3}
                            />
                        </div>
                        <MetaYearChip year={goalYear} options={yearOptions} onChange={setGoalYear} />
                        <MetaCategoryChipPicker
                            categories={pilarCategories}
                            value={lifeCategory}
                            onChange={setLifeCategory}
                        />
                        <MetaGoalKindPicker value={goalKind} onChange={setGoalKind} />
                        <MetaGoalIconPicker value={goalIcon} onChange={setGoalIcon} />

                        {goal ? (
                            <div className="meta-form-advanced">
                                <button
                                    type="button"
                                    className="meta-form-advanced__toggle"
                                    aria-expanded={advancedOpen}
                                    onClick={() => setAdvancedOpen((v) => !v)}
                                >
                                    Prioridade, status e prazo
                                </button>
                                {advancedOpen ? (
                                    <div className="meta-form-advanced__body">
                                        <div className="meta-modal__money-row">
                                            <div className="meta-form-field">
                                                <label className="meta-form-field__label" htmlFor="meta-quadrant">
                                                    Prioridade (matriz)
                                                </label>
                                                <select
                                                    id="meta-quadrant"
                                                    className="meta-form-select"
                                                    value={quadrant}
                                                    onChange={(e) => setQuadrant(e.target.value as MetaQuadrant)}
                                                >
                                                    {META_QUADRANT_KEYS.map((k) => (
                                                        <option key={k} value={k}>
                                                            {META_QUADRANTS[k].label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="meta-form-field">
                                                <label className="meta-form-field__label" htmlFor="meta-status">
                                                    Status
                                                </label>
                                                <select
                                                    id="meta-status"
                                                    className="meta-form-select"
                                                    value={status}
                                                    onChange={(e) => setStatus(e.target.value as MetaStatus)}
                                                >
                                                    {META_STATUS_KEYS.map((k) => (
                                                        <option key={k} value={k}>
                                                            {META_STATUSES[k].label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>
                                        <div className="meta-modal__money-row">
                                            <div className="meta-form-field">
                                                <label className="meta-form-field__label" htmlFor="meta-quarter">
                                                    Trimestre
                                                </label>
                                                <select
                                                    id="meta-quarter"
                                                    className="meta-form-select"
                                                    value={quarter}
                                                    onChange={(e) => setQuarter(e.target.value)}
                                                >
                                                    <option value="">—</option>
                                                    {META_QUARTERS.map((q) => (
                                                        <option key={q} value={q}>
                                                            {q}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="meta-form-field">
                                                <label className="meta-form-field__label" htmlFor="meta-deadline">
                                                    Prazo
                                                </label>
                                                <input
                                                    id="meta-deadline"
                                                    type="date"
                                                    className="meta-form-input"
                                                    value={targetDeadline}
                                                    onChange={(e) => setTargetDeadline(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                        <div className="meta-form-field">
                                            <label className="meta-form-field__label" htmlFor="meta-progress">
                                                Progresso (%)
                                            </label>
                                            <input
                                                id="meta-progress"
                                                type="number"
                                                className="meta-form-input"
                                                min={0}
                                                max={100}
                                                step={1}
                                                value={progressPercent}
                                                onChange={(e) => setProgressPercent(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                ) : null}
                            </div>
                        ) : null}

                        {goal && onDelete ? (
                            <div className="meta-modal__danger">
                                <button
                                    type="button"
                                    className="meta-form-dialog__delete"
                                    onClick={onDelete}
                                    disabled={busy}
                                >
                                    Excluir meta
                                </button>
                            </div>
                        ) : null}
                    </DialogForm>
                </DialogBody>
            </DialogPanel>
        </Dialog>
    );
}