import { useCallback, useEffect, useRef, useState } from 'react';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { DatePicker } from '../../../../components/ui/date-picker';
import { FormField, FormSelect } from '../../../../components/ui/form';
import { useFinanceData } from '../../../../app/FinanceDataProvider';
import { updateLifeProject } from '../../api/projects';
import {
    PROJECT_BOARD_COLUMNS,
    PROJECT_BOARD_ORDER,
    normalizeProjectBoardStatus,
    projectBoardAccent
} from '../../domain/projectBoard';
import { projectCompletionPct } from '../../domain/projectMeta';
import { useConfirm } from '../../../../components/ui/confirm';
import { ProjetoMembersField } from './ProjetoMembersField';
import { ProjetoTagsMultiSelect } from './ProjetoTagsMultiSelect';
import { ProjetoTaskList } from './ProjetoTaskList';
import type { LifeProject, LifeTask, ProjectBoardStatus } from '../../types';

type Props = {
    project: LifeProject;
    tasks: LifeTask[];
    open: boolean;
    onClose: () => void;
    inviteBusy: boolean;
    onInvite: (userId: string) => void;
    inviteError?: string | null;
    onRemoveMember?: (userId: string) => void;
    canManageMembers?: boolean;
    onOpenTask: (id: string) => void;
    onCreateTask: () => void;
    onSaved: () => Promise<void>;
    savedTagOptions: string[];
    onPersistTagLabel?: (label: string) => Promise<void>;
    canDeleteProject?: boolean;
    onDeleteProject?: () => void | Promise<void>;
    deleteProjectBusy?: boolean;
};

function toDayKey(raw: string | null | undefined | Date): string {
    if (raw == null || raw === '') return '';
    if (raw instanceof Date) {
        if (Number.isNaN(raw.getTime())) return '';
        const y = raw.getFullYear();
        const m = String(raw.getMonth() + 1).padStart(2, '0');
        const d = String(raw.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    const s = String(raw).trim().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

const PRIORITY_OPTS = [
    { value: 'baixa', label: 'Baixa' },
    { value: 'media', label: 'Média' },
    { value: 'alta', label: 'Alta' }
] as const;

export function ProjetoDetailPanel({
    project,
    tasks,
    open,
    onClose,
    inviteBusy,
    onInvite,
    inviteError,
    onRemoveMember,
    canManageMembers = false,
    onOpenTask,
    onCreateTask,
    onSaved,
    savedTagOptions,
    onPersistTagLabel,
    canDeleteProject,
    onDeleteProject,
    deleteProjectBusy
}: Props) {
    const { confirm } = useConfirm();
    const { patchUserLifeProject } = useFinanceData();
    const panelRef = useRef<HTMLElement>(null);
    const [title, setTitle] = useState(project.title);
    const [description, setDescription] = useState(project.description ?? '');
    const [priority, setPriority] = useState(project.priority);
    const [startDate, setStartDate] = useState(() => toDayKey(project.startDate));
    const [dueDate, setDueDate] = useState(() => toDayKey(project.dueDate));
    const [tags, setTags] = useState<string[]>(project.tags ?? []);
    const [boardStatus, setBoardStatus] = useState(project.boardStatus ?? 'backlog');
    const [saveBusy, setSaveBusy] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const datesRef = useRef({ startDate, dueDate });
    datesRef.current = { startDate, dueDate };

    const accent = projectBoardAccent(boardStatus);
    const progressPct = projectCompletionPct(project);
    const datesSaveGen = useRef(0);
    const datesInflightRef = useRef(0);
    const datesDirtyRef = useRef(false);
    const datesPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const datesRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const scheduleDataRefresh = useCallback(() => {
        if (datesRefreshTimerRef.current) clearTimeout(datesRefreshTimerRef.current);
        datesRefreshTimerRef.current = setTimeout(() => {
            datesRefreshTimerRef.current = null;
            void onSaved();
        }, 350);
    }, [onSaved]);

    const syncDatesFromProject = useCallback((nextStart?: string | null, nextDue?: string | null) => {
        setStartDate(toDayKey(nextStart));
        setDueDate(toDayKey(nextDue));
        datesRef.current = {
            startDate: toDayKey(nextStart),
            dueDate: toDayKey(nextDue)
        };
    }, []);

    useEffect(() => {
        if (!open) return;
        setTitle(project.title);
        setDescription(project.description ?? '');
        setPriority(project.priority);
        datesDirtyRef.current = false;
        syncDatesFromProject(project.startDate, project.dueDate);
        setTags(project.tags ?? []);
        setBoardStatus(project.boardStatus ?? 'backlog');
        setSaveError(null);
    }, [open, project.id, syncDatesFromProject]);

    useEffect(() => {
        if (!open || saveBusy || datesInflightRef.current > 0 || datesDirtyRef.current) return;
        const serverStart = toDayKey(project.startDate);
        const serverDue = toDayKey(project.dueDate);
        const localStart = toDayKey(startDate);
        const localDue = toDayKey(dueDate);
        if (serverStart === localStart && serverDue === localDue) return;
        syncDatesFromProject(project.startDate, project.dueDate);
    }, [open, saveBusy, project.startDate, project.dueDate, startDate, dueDate, syncDatesFromProject]);

    useEffect(() => {
        return () => {
            if (datesRefreshTimerRef.current) clearTimeout(datesRefreshTimerRef.current);
            if (datesPersistTimerRef.current) clearTimeout(datesPersistTimerRef.current);
        };
    }, []);

    const persist = useCallback(
        async (patch: Parameters<typeof updateLifeProject>[1]) => {
            setSaveBusy(true);
            setSaveError(null);
            const dayPatch = { ...patch };
            if ('startDate' in dayPatch) {
                dayPatch.startDate = dayPatch.startDate ? toDayKey(String(dayPatch.startDate)) || null : null;
            }
            if ('dueDate' in dayPatch) {
                dayPatch.dueDate = dayPatch.dueDate ? toDayKey(String(dayPatch.dueDate)) || null : null;
            }
            try {
                const updated = await updateLifeProject(project.id, dayPatch);
                patchUserLifeProject(updated);
                if ('startDate' in dayPatch || 'dueDate' in dayPatch) {
                    datesDirtyRef.current = false;
                    syncDatesFromProject(updated.startDate, updated.dueDate);
                }
                await onSaved();
            } catch (e) {
                setSaveError(e instanceof Error ? e.message : 'Erro ao salvar');
            } finally {
                setSaveBusy(false);
            }
        },
        [project.id, onSaved, patchUserLifeProject, syncDatesFromProject]
    );

    const flushProjectDates = useCallback(() => {
        const gen = datesSaveGen.current;
        datesInflightRef.current += 1;
        void (async () => {
            try {
                const { startDate: rawStart, dueDate: rawDue } = datesRef.current;
                const startKey = rawStart ? toDayKey(rawStart) || null : null;
                const dueKey = rawDue ? toDayKey(rawDue) || null : null;
                const updated = await updateLifeProject(project.id, {
                    startDate: startKey,
                    dueDate: dueKey
                });
                if (gen !== datesSaveGen.current) {
                    if (datesPersistTimerRef.current) clearTimeout(datesPersistTimerRef.current);
                    datesPersistTimerRef.current = setTimeout(() => {
                        datesPersistTimerRef.current = null;
                        flushProjectDates();
                    }, 120);
                    return;
                }
                datesDirtyRef.current = false;
                patchUserLifeProject(updated);
                syncDatesFromProject(updated.startDate, updated.dueDate);
                setSaveError(null);
                scheduleDataRefresh();
            } catch (e) {
                if (gen === datesSaveGen.current) {
                    setSaveError(e instanceof Error ? e.message : 'Erro ao salvar as datas');
                }
            } finally {
                datesInflightRef.current = Math.max(0, datesInflightRef.current - 1);
            }
        })();
    }, [project.id, patchUserLifeProject, scheduleDataRefresh, syncDatesFromProject]);

    const schedulePersistProjectDates = useCallback(() => {
        datesSaveGen.current += 1;
        if (datesPersistTimerRef.current) clearTimeout(datesPersistTimerRef.current);
        datesPersistTimerRef.current = setTimeout(() => {
            datesPersistTimerRef.current = null;
            flushProjectDates();
        }, 400);
    }, [flushProjectDates]);

    async function saveFields() {
        const trimmed = title.trim();
        if (!trimmed) {
            setSaveError('O título é obrigatório.');
            return;
        }
        const { startDate: refStart, dueDate: refDue } = datesRef.current;
        await persist({
            title: trimmed,
            description,
            priority,
            startDate: refStart ? toDayKey(refStart) || null : null,
            dueDate: refDue ? toDayKey(refDue) || null : null,
            tags
        });
    }

    function setProjectTags(next: string[]) {
        setTags(next);
        void persist({ tags: next });
    }

    async function onDeleteClick() {
        if (!onDeleteProject || deleteProjectBusy) return;
        const ok = await confirm({
            title: 'Excluir projeto',
            message: `Remover «${project.title}»? As tarefas permanecem, só saem deste projeto.`,
            confirmLabel: 'Excluir',
            tone: 'danger'
        });
        if (!ok) return;
        onClose();
        void onDeleteProject();
    }

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    useEffect(() => {
        if (open && panelRef.current) panelRef.current.focus();
    }, [open]);

    if (!open) return null;

    return (
        <div className="tarefas-projeto-panel-root" role="presentation">
            <button type="button" className="tarefas-projeto-panel__backdrop" aria-label="Fechar painel" onClick={onClose} />
            <aside
                ref={panelRef}
                className="tarefas-projeto-panel tarefas-projeto-panel--wide"
                role="dialog"
                aria-modal="true"
                aria-labelledby="tarefas-projeto-panel-title"
                tabIndex={-1}
                style={{ '--tarefas-projeto-accent': accent } as React.CSSProperties}
            >
                <header className="tarefas-projeto-panel__banner" aria-hidden />
                <header className="tarefas-projeto-panel__head">
                    <input
                        id="tarefas-projeto-panel-title"
                        className="tarefas-projeto-panel__title-input"
                        value={title}
                        disabled={saveBusy}
                        onChange={(e) => setTitle(e.target.value)}
                        onBlur={() => {
                            if (title.trim() !== project.title) void saveFields();
                        }}
                        aria-label="Título do projeto"
                    />
                    <div className="tarefas-projeto-panel__head-actions">
                        {canDeleteProject && onDeleteProject ? (
                            <button
                                type="button"
                                className="tarefas-projeto-panel__icon-btn tarefas-projeto-panel__icon-btn--danger"
                                aria-label="Excluir projeto"
                                title="Excluir projeto"
                                disabled={deleteProjectBusy || saveBusy}
                                onClick={() => void onDeleteClick()}
                            >
                                <MaterialIcon name="delete" variant="app" opticalSize={20} />
                            </button>
                        ) : null}
                        <button type="button" className="tarefas-projeto-panel__close" aria-label="Fechar" onClick={onClose}>
                            <MaterialIcon name="close" variant="app" opticalSize={22} />
                        </button>
                    </div>
                </header>

                <div className="tarefas-projeto-panel__scroll">
                    <div className="tarefas-projeto-panel__progress tarefas-projeto-panel__progress--compact" aria-hidden>
                        <span style={{ width: `${progressPct}%` }} />
                    </div>
                    <p className="tarefas-projeto-panel__progress-label">{progressPct}% das tarefas concluídas</p>

                    <div className="tarefas-projeto-panel__grid tarefas-projeto-panel__grid--pair">
                        <FormField id="proj-board" label="Status">
                            <FormSelect
                                id="proj-board"
                                value={normalizeProjectBoardStatus(boardStatus)}
                                disabled={saveBusy}
                                onChange={(e) => {
                                    const v = e.target.value as ProjectBoardStatus;
                                    setBoardStatus(v);
                                    void persist({ boardStatus: v });
                                }}
                            >
                                {PROJECT_BOARD_ORDER.filter((k) => k !== 'archived').map((k) => (
                                    <option key={k} value={k}>
                                        {PROJECT_BOARD_COLUMNS[k].label}
                                    </option>
                                ))}
                            </FormSelect>
                        </FormField>
                        <FormField id="proj-priority" label="Prioridade">
                            <FormSelect
                                id="proj-priority"
                                value={priority}
                                disabled={saveBusy}
                                onChange={(e) => {
                                    const v = e.target.value;
                                    setPriority(v);
                                    void persist({ priority: v });
                                }}
                            >
                                {PRIORITY_OPTS.map((o) => (
                                    <option key={o.value} value={o.value}>
                                        {o.label}
                                    </option>
                                ))}
                            </FormSelect>
                        </FormField>
                    </div>

                    <div className="tarefas-projeto-panel__grid tarefas-projeto-panel__grid--pair">
                        <FormField id="proj-start" label="Início">
                            <DatePicker
                                value={startDate}
                                onChange={(v) => {
                                    datesDirtyRef.current = true;
                                    setStartDate(v);
                                    datesRef.current = { ...datesRef.current, startDate: v };
                                    schedulePersistProjectDates();
                                }}
                            />
                        </FormField>
                        <FormField id="proj-due" label="Prazo">
                            <DatePicker
                                value={dueDate}
                                onChange={(v) => {
                                    datesDirtyRef.current = true;
                                    setDueDate(v);
                                    datesRef.current = { ...datesRef.current, dueDate: v };
                                    schedulePersistProjectDates();
                                }}
                            />
                        </FormField>
                    </div>

                    <div className="tarefas-projeto-panel__tags-members">
                        <div className="tarefas-projeto-panel__tags-block">
                            <span className="tarefas-projeto-panel__section-label">Tags</span>
                            <ProjetoTagsMultiSelect
                                selected={tags}
                                options={savedTagOptions}
                                disabled={saveBusy}
                                onChange={setProjectTags}
                                onSaveNewTag={onPersistTagLabel}
                            />
                        </div>
                        <div className="tarefas-projeto-panel__members-block">
                            <ProjetoMembersField
                                members={project.members ?? []}
                                canManage={canManageMembers}
                                inviteBusy={inviteBusy}
                                inviteError={inviteError}
                                onInvite={onInvite}
                                onRemove={onRemoveMember}
                            />
                        </div>
                    </div>

                    <label className="tarefas-projeto-panel__desc-wrap">
                        <span className="tarefas-projeto-panel__section-label">Descrição</span>
                        <textarea
                            className="tarefas-projeto-panel__desc-free"
                            rows={5}
                            value={description}
                            disabled={saveBusy}
                            placeholder="Contexto, objetivos, critérios de sucesso…"
                            onChange={(e) => setDescription(e.target.value)}
                            onBlur={() => {
                                if ((description || '') !== (project.description || '')) void saveFields();
                            }}
                        />
                    </label>

                    <ProjetoTaskList tasks={tasks} onOpen={onOpenTask} onCreate={onCreateTask} onSaved={onSaved} />

                    {saveError ? (
                        <p role="alert" className="tarefas-projeto-panel__error">
                            {saveError}
                        </p>
                    ) : null}
                </div>

                <footer className="tarefas-projeto-panel__foot">
                    <button type="button" className="tarefas-projeto-panel__save" disabled={saveBusy} onClick={() => void saveFields()}>
                        {saveBusy ? 'Salvando…' : 'Salvar projeto'}
                    </button>
                </footer>
            </aside>
        </div>
    );
}