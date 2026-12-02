import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { useFinanceData } from '../../../app/FinanceDataProvider';
import { useConfirm } from '../../../components/ui/confirm';
import { deleteGoal, updateGoal } from '../api/goals';
import { useMetasHeaderWorkspaceRegistration } from '../context/MetasHeaderSlotContext';
import { metaCategoryDisplay } from '../domain/metaCategoryDisplay';
import { useMetasPilarCategories } from '../hooks/useMetasPilarCategories';
import { metaGoalKindMeta } from '../domain/goalKinds';
import { metaFichaProgress, tasksWithSyncedProgress } from '../domain/metaFichaProgress';
import { META_STATUSES, normalizeMetaStatus } from '../domain/metaStatuses';
import { normalizeMetaGoal } from '../domain/metasDashboard';
import type { LifeGoal, MetaTask } from '../types';
import { MetaFormModal } from '../components/MetaFormModal';
import { MetasPageShell } from '../components/MetasPageShell';
import '../styles/metas.css';

function formatDeadline(iso: string | null | undefined): string {
    if (!iso) return 'Prazo';
    const s = String(iso).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return 'Prazo';
    const [y, m, d] = s.split('-');
    return `${d}/${m}/${y}`;
}

function statusChipClass(status: string): string {
    const s = normalizeMetaStatus(status);
    if (s === 'concluida') return 'meta-ficha-chip--done';
    if (s === 'planejada') return 'meta-ficha-chip--planned';
    return 'meta-ficha-chip--active';
}

export function MetaFichaPage() {
    const { goalId } = useParams<{ goalId: string }>();
    const navigate = useNavigate();
    const { data, refresh } = useFinanceData();
    const { confirm } = useConfirm();
    const pilarCategories = useMetasPilarCategories();
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [descriptionDraft, setDescriptionDraft] = useState('');
    const [obstacleDraft, setObstacleDraft] = useState('');
    const [taskDraft, setTaskDraft] = useState('');
    const [saving, setSaving] = useState(false);

    const goal = useMemo(() => {
        const list = (data?.userGoals ?? []) as LifeGoal[];
        const raw = list.find((g) => g.id === goalId);
        if (!raw) return null;
        const n = normalizeMetaGoal(raw) as LifeGoal;
        return {
            ...n,
            obstacles: Array.isArray(raw.obstacles) ? raw.obstacles : [],
            tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
            description: raw.description ?? '',
            goalKind: raw.goalKind ?? 'fazer_algo',
            goalIcon: raw.goalIcon ?? 'track_changes',
            quarter: raw.quarter ?? '',
            targetDeadline: raw.targetDeadline ?? null
        };
    }, [data?.userGoals, goalId]);

    useMetasHeaderWorkspaceRegistration(null);

    useEffect(() => {
        if (goal) setDescriptionDraft(goal.description ?? '');
    }, [goal?.id, goal?.description]);

    const progress = useMemo(() => (goal ? metaFichaProgress(goal) : null), [goal]);

    const persist = useCallback(
        async (patch: Partial<LifeGoal> & { tasks?: MetaTask[]; obstacles?: string[] }) => {
            if (!goal) return;
            setSaving(true);
            try {
                let progressPercent = goal.progressPercent;
                if (patch.tasks) {
                    const synced = tasksWithSyncedProgress(patch.tasks);
                    if (synced.progressPercent !== undefined) progressPercent = synced.progressPercent;
                }
                if (patch.progressPercent !== undefined) progressPercent = patch.progressPercent;
                await updateGoal(goal.id, {
                    name: patch.name ?? goal.name,
                    lifeCategory: patch.lifeCategory ?? goal.lifeCategory,
                    quadrant: patch.quadrant ?? goal.quadrant,
                    status: patch.status ?? goal.status,
                    progressPercent,
                    goalYear: patch.goalYear ?? goal.goalYear,
                    linkedAccountIds: goal.linkedAccountIds ?? [],
                    description: patch.description !== undefined ? patch.description : goal.description,
                    obstacles: patch.obstacles ?? goal.obstacles,
                    tasks: patch.tasks ?? goal.tasks,
                    targetDeadline: patch.targetDeadline !== undefined ? patch.targetDeadline : goal.targetDeadline,
                    quarter: patch.quarter !== undefined ? patch.quarter : goal.quarter,
                    goalKind: patch.goalKind ?? goal.goalKind,
                    goalIcon: patch.goalIcon ?? goal.goalIcon
                });
                await refresh();
            } finally {
                setSaving(false);
            }
        },
        [goal, refresh]
    );

    const onDelete = useCallback(async () => {
        if (!goal) return;
        const ok = await confirm({
            title: 'Excluir meta',
            message: `Remover «${goal.name}»?`,
            confirmLabel: 'Excluir',
            tone: 'danger'
        });
        if (!ok) return;
        await deleteGoal(goal.id);
        await refresh();
        navigate('/metas', { replace: true });
    }, [confirm, goal, navigate, refresh]);

    if (!data) return null;
    if (!goal) return <Navigate to="/metas" replace />;

    const cat = metaCategoryDisplay(goal.lifeCategory, pilarCategories);
    const kind = metaGoalKindMeta(goal.goalKind);
    const statusKey = normalizeMetaStatus(goal.status);
    const statusLabel = META_STATUSES[statusKey as keyof typeof META_STATUSES]?.label ?? goal.status;

    const addObstacle = () => {
        const text = obstacleDraft.trim();
        if (!text) return;
        void persist({ obstacles: [...goal.obstacles, text] });
        setObstacleDraft('');
    };

    const addTask = () => {
        const title = taskDraft.trim();
        if (!title) return;
        const id = crypto.randomUUID();
        void persist({ tasks: [...goal.tasks, { id, title, done: false }] });
        setTaskDraft('');
    };

    const toggleTask = (taskId: string) => {
        const next = goal.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t));
        void persist({ tasks: next });
    };

    const saveDescription = () => {
        if ((goal.description ?? '') === descriptionDraft.trim()) return;
        void persist({ description: descriptionDraft.trim() });
    };

    return (
        <MetasPageShell variant="ficha">
            <div className="meta-ficha">
                <header className="meta-ficha__top">
                    <div className="meta-ficha__title-row">
                        <Link to="/metas" className="meta-ficha__back" aria-label="Voltar para metas">
                            <MaterialIcon name="arrow_back" variant="app" opticalSize={22} />
                        </Link>
                        <h1 className="meta-ficha__title">{goal.name}</h1>
                        <div className="meta-ficha__top-actions">
                            <button type="button" className="meta-ficha__icon-btn meta-ficha__icon-btn--danger" aria-label="Excluir" onClick={() => void onDelete()}>
                                <MaterialIcon name="delete" variant="app" opticalSize={22} />
                            </button>
                            <button type="button" className="meta-ficha__icon-btn" aria-label="Configurações" onClick={() => setSettingsOpen(true)}>
                                <MaterialIcon name="settings" variant="app" opticalSize={22} />
                            </button>
                        </div>
                    </div>
                    <div className="meta-ficha__chips" role="list">
                        <span className={`meta-ficha-chip ${statusChipClass(goal.status)}`} role="listitem">
                            {statusLabel}
                        </span>
                        <span className="meta-ficha-chip meta-ficha-chip--kind" role="listitem">
                            <MaterialIcon name={goal.goalIcon || kind.icon} variant="app" opticalSize={16} />
                            {kind.label}
                        </span>
                        <span className="meta-ficha-chip meta-ficha-chip--year" role="listitem">
                            {goal.goalYear}
                        </span>
                        <span className="meta-ficha-chip meta-ficha-chip--deadline" role="listitem">
                            {formatDeadline(goal.targetDeadline)}
                        </span>
                        <span
                            className="meta-ficha-chip meta-ficha-chip--area"
                            style={{ '--chip-color': cat.color } as React.CSSProperties}
                            role="listitem"
                        >
                            <span className="meta-ficha-chip__dot" aria-hidden="true" />
                            {cat.label}
                        </span>
                        {goal.quarter ? (
                            <span className="meta-ficha-chip meta-ficha-chip--quarter" role="listitem">
                                {goal.quarter}
                            </span>
                        ) : null}
                    </div>
                </header>

                <div className="meta-ficha__body">
                    <aside className="meta-ficha__aside">
                        <section className="meta-ficha-panel" aria-labelledby="meta-ficha-progress-title">
                            <div className="meta-ficha-progress__head">
                                <span id="meta-ficha-progress-title" className="meta-ficha-progress__pct">
                                    {progress?.percent ?? 0}%
                                </span>
                                <span className="meta-ficha-progress__milestones">{progress?.milestoneLabel}</span>
                            </div>
                            <span
                                className="meta-ficha-progress__bar"
                                role="progressbar"
                                aria-valuenow={progress?.percent ?? 0}
                                aria-valuemin={0}
                                aria-valuemax={100}
                            >
                                <span
                                    className="meta-ficha-progress__fill"
                                    style={{
                                        width: `${progress?.percent ?? 0}%`,
                                        background: cat.color
                                    }}
                                />
                            </span>
                            <button type="button" className="meta-ficha-link-btn" disabled={saving}>
                                <MaterialIcon name="link" variant="app" opticalSize={18} />
                                {kind.moduleKey === 'cofrinho' ? 'Vincular cofrinho' : 'Vincular progresso'}
                            </button>
                        </section>

                        <section className="meta-ficha-panel">
                            <label className="meta-ficha-panel__label" htmlFor="meta-ficha-description">
                                Descrição
                            </label>
                            <textarea
                                id="meta-ficha-description"
                                className="meta-ficha-description"
                                placeholder="Adicionar descrição…"
                                value={descriptionDraft}
                                onChange={(e) => setDescriptionDraft(e.target.value)}
                                onBlur={saveDescription}
                                rows={4}
                            />
                        </section>

                        <section className="meta-ficha-panel" aria-labelledby="meta-ficha-obstacles-title">
                            <h2 id="meta-ficha-obstacles-title" className="meta-ficha-panel__label meta-ficha-panel__label--row">
                                <MaterialIcon name="warning" variant="app" opticalSize={18} />
                                Obstáculos
                            </h2>
                            {goal.obstacles.length > 0 ? (
                                <ul className="meta-ficha-obstacles">
                                    {goal.obstacles.map((o) => (
                                        <li key={o}>{o}</li>
                                    ))}
                                </ul>
                            ) : null}
                            <div className="meta-ficha-obstacle-form">
                                <input
                                    type="text"
                                    className="meta-ficha-obstacle-input"
                                    placeholder="Ex: falta de tempo"
                                    value={obstacleDraft}
                                    onChange={(e) => setObstacleDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            addObstacle();
                                        }
                                    }}
                                />
                                <button type="button" className="meta-ficha-obstacle-add" onClick={addObstacle}>
                                    Adicionar
                                </button>
                            </div>
                        </section>
                    </aside>

                    <section className="meta-ficha__tasks" aria-labelledby="meta-ficha-tasks-title">
                        <header className="meta-ficha-tasks__head">
                            <MaterialIcon name="layers" variant="app" opticalSize={22} className="meta-ficha-tasks__icon" />
                            <h2 id="meta-ficha-tasks-title">
                                {goal.tasks.filter((t) => t.done).length}/{goal.tasks.length}
                            </h2>
                        </header>
                        {goal.tasks.length > 0 ? (
                            <ul className="meta-ficha-task-list">
                                {goal.tasks.map((task) => (
                                    <li key={task.id}>
                                        <label className="meta-ficha-task-row">
                                            <input
                                                type="checkbox"
                                                checked={task.done}
                                                onChange={() => toggleTask(task.id)}
                                            />
                                            <span className={task.done ? 'is-done' : ''}>{task.title}</span>
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        ) : null}
                        <button type="button" className="meta-ficha-new-task" onClick={() => {}} aria-hidden={true} style={{ display: goal.tasks.length ? 'none' : 'flex' }}>
                            <MaterialIcon name="add" variant="app" opticalSize={28} />
                            Nova tarefa
                        </button>
                        <div className="meta-ficha-task-compose">
                            <input
                                type="text"
                                className="meta-ficha-task-input"
                                placeholder="Nova tarefa"
                                value={taskDraft}
                                onChange={(e) => setTaskDraft(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        addTask();
                                    }
                                }}
                            />
                            <button type="button" className="meta-ficha-task-add" onClick={addTask}>
                                Adicionar
                            </button>
                        </div>
                    </section>
                </div>
            </div>

            <MetaFormModal
                open={settingsOpen}
                goal={goal}
                defaultYear={goal.goalYear}
                accounts={data.userAccounts}
                onClose={() => setSettingsOpen(false)}
                onSaved={async () => {
                    await refresh();
                    setSettingsOpen(false);
                }}
                onDelete={() => void onDelete()}
            />
        </MetasPageShell>
    );
}