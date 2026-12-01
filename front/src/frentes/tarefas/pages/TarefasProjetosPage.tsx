import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useFinanceData } from '../../../app/FinanceDataProvider';
import { TarefasPageSkeleton } from '../../../components/skeleton/TarefasPageSkeleton';
import { useFinanceShellVeil } from '../../../hooks/useFinanceShellVeil';
import {
    createLifeProject,
    createLifeProjectTag,
    deleteLifeProject,
    inviteLifeProjectMember,
    removeLifeProjectMember,
    updateLifeProject
} from '../api/projects';
import { mergeProjectTagOptions } from '../domain/projectTagOptions';
import { ProjetoDetailPanel } from '../components/projetos/ProjetoDetailPanel';
import { ProjetoHubAnalytics } from '../components/projetos/ProjetoHubAnalytics';
import { ProjetoKanbanBoard } from '../components/projetos/ProjetoKanbanBoard';
import { TaskDetailModal } from '../components/TaskDetailModal';
import { TarefasPageShell } from '../components/TarefasPageShell';
import { filterTasksForProject, normalizeProjectBoardStatus } from '../domain/projectBoard';
import { normalizeLifeTask } from '../domain/tarefasHome';
import { useLifeTaskCategories } from '../hooks/useLifeTaskCategories';
import { useTarefasModals } from '../hooks/useTarefasModals';
import type { LifeProject, LifeTask, ProjectBoardStatus } from '../types';
import '../styles/tarefas.css';

export function TarefasProjetosPage() {
    const { data, error, refresh, patchUserLifeProject, removeUserLifeProject } = useFinanceData();

    const inviteErrorMessage = useCallback((err: unknown): string => {
        const raw = err instanceof Error ? err.message : 'Não foi possível adicionar o membro.';
        if (/meu mundo|mesma casa|household/i.test(raw)) {
            return 'Reinicie o back-end (npm run dev): a API ainda está com a regra antiga de convite.';
        }
        return raw;
    }, []);
    const showSkeleton = useFinanceShellVeil('tarefas');
    const [createBusy, setCreateBusy] = useState(false);
    const [searchParams, setSearchParams] = useSearchParams();
    const [panelProjectId, setPanelProjectId] = useState<string | null>(null);
    const [panelOpen, setPanelOpen] = useState(false);
    const [panelProjectBootstrap, setPanelProjectBootstrap] = useState<LifeProject | null>(null);
    const [inviteBusy, setInviteBusy] = useState(false);
    const [inviteError, setInviteError] = useState<string | null>(null);
    const [deleteProjectBusy, setDeleteProjectBusy] = useState(false);
    const modals = useTarefasModals();
    const categories = useLifeTaskCategories();

    const projects = useMemo(
        () => (data?.userLifeProjects ?? []).filter((p) => !p.archived) as LifeProject[],
        [data?.userLifeProjects]
    );

    const [boardOverrides, setBoardOverrides] = useState<Record<string, ProjectBoardStatus>>({});
    const [moveError, setMoveError] = useState<string | null>(null);

    useEffect(() => {
        setBoardOverrides((prev) => {
            if (!Object.keys(prev).length) return prev;
            const next = { ...prev };
            let changed = false;
            for (const id of Object.keys(prev)) {
                const server = projects.find((p) => p.id === id);
                if (!server) continue;
                if (normalizeProjectBoardStatus(server.boardStatus) === prev[id]) {
                    delete next[id];
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
    }, [projects]);

    const displayProjects = useMemo(() => {
        let base = projects;
        if (panelProjectBootstrap && !base.some((p) => p.id === panelProjectBootstrap.id)) {
            base = [...base, panelProjectBootstrap];
        }
        return base.map((p) => {
            const next = boardOverrides[p.id];
            return next ? { ...p, boardStatus: next } : p;
        });
    }, [projects, boardOverrides, panelProjectBootstrap]);

    const panelProject = useMemo(() => {
        if (!panelProjectId) return null;
        const fromList = displayProjects.find((p) => p.id === panelProjectId);
        if (fromList) return fromList;
        if (panelProjectBootstrap?.id === panelProjectId) return panelProjectBootstrap;
        return null;
    }, [displayProjects, panelProjectId, panelProjectBootstrap]);

    const panelTasks = useMemo(() => {
        if (!panelProjectId) return [];
        const raw = (data?.userLifeTasks ?? []) as LifeTask[];
        return filterTasksForProject(raw.map(normalizeLifeTask), panelProjectId);
    }, [data?.userLifeTasks, panelProjectId]);

    const editing = modals.editingId
        ? ((data?.userLifeTasks ?? []) as LifeTask[]).map(normalizeLifeTask).find((t) => t.id === modals.editingId) ?? null
        : null;

    const savedTagOptions = useMemo(
        () => mergeProjectTagOptions(data?.userLifeProjectTags ?? [], projects),
        [data?.userLifeProjectTags, projects]
    );

    useEffect(() => {
        if (panelOpen) setInviteError(null);
    }, [panelProjectId, panelOpen]);

    useEffect(() => {
        const deepId = searchParams.get('p');
        if (!deepId || !projects.some((p) => p.id === deepId)) return;
        setPanelProjectId(deepId);
        setPanelOpen(true);
        const next = new URLSearchParams(searchParams);
        next.delete('p');
        setSearchParams(next, { replace: true });
    }, [searchParams, setSearchParams, projects]);

    const onRefresh = useCallback(async () => {
        await refresh();
    }, [refresh]);

    const onPersistTagLabel = useCallback(
        async (label: string) => {
            await createLifeProjectTag(label);
            await onRefresh();
        },
        [onRefresh]
    );

    const openProject = useCallback((id: string) => {
        setPanelProjectId(id);
        setPanelOpen(true);
    }, []);

    const onCreateInColumn = useCallback(
        async (column: ProjectBoardStatus) => {
            if (createBusy) return;
            setCreateBusy(true);
            try {
                const project = await createLifeProject({
                    title: 'Novo projeto',
                    tags: [],
                    boardStatus: column
                });
                patchUserLifeProject(project);
                setPanelProjectBootstrap(project);
                openProject(project.id);
                void onRefresh().finally(() => {
                    setPanelProjectBootstrap((prev) => (prev?.id === project.id ? null : prev));
                });
            } finally {
                setCreateBusy(false);
            }
        },
        [createBusy, onRefresh, openProject, patchUserLifeProject]
    );

    const onMoveProject = useCallback(
        async (projectId: string, column: ProjectBoardStatus) => {
            const target = normalizeProjectBoardStatus(column);
            const base = projects.find((p) => p.id === projectId);
            if (!base) return;

            let committed = false;
            setBoardOverrides((prev) => {
                const from = normalizeProjectBoardStatus(prev[projectId] ?? base.boardStatus ?? 'backlog');
                if (from === target) return prev;
                committed = true;
                return { ...prev, [projectId]: target };
            });
            if (!committed) return;

            setMoveError(null);
            try {
                await updateLifeProject(projectId, { boardStatus: target });
                await onRefresh();
                window.dispatchEvent(new Event('finance:data-changed'));
            } catch (e) {
                setBoardOverrides((prev) => {
                    const next = { ...prev };
                    delete next[projectId];
                    return next;
                });
                setMoveError(e instanceof Error ? e.message : 'Não foi possível mover o projeto.');
            }
        },
        [projects, onRefresh]
    );

    const onCreateTask = useCallback(() => {
        if (!panelProjectId) return;
        modals.openCreateAt({ projectId: panelProjectId, projectBoardStatus: 'backlog' });
    }, [modals, panelProjectId]);

    const currentUserId = data?.userProfile?.id;
    const canManageMembers = Boolean(panelProject && currentUserId && panelProject.userId === currentUserId);

    const onInvite = useCallback(
        async (userId: string) => {
            if (!panelProjectId || !userId) return;
            setInviteBusy(true);
            setInviteError(null);
            try {
                const updated = await inviteLifeProjectMember(panelProjectId, { userId, role: 'editor' });
                patchUserLifeProject(updated);
                void onRefresh();
            } catch (e) {
                setInviteError(inviteErrorMessage(e));
            } finally {
                setInviteBusy(false);
            }
        },
        [panelProjectId, onRefresh, patchUserLifeProject, inviteErrorMessage]
    );

    const onRemoveMember = useCallback(
        async (userId: string) => {
            if (!panelProjectId || !userId) return;
            setInviteBusy(true);
            try {
                const updated = await removeLifeProjectMember(panelProjectId, userId);
                patchUserLifeProject(updated);
                void onRefresh();
            } finally {
                setInviteBusy(false);
            }
        },
        [panelProjectId, onRefresh, patchUserLifeProject]
    );

    const onDeleteProject = useCallback(async () => {
        const id = panelProjectId;
        if (!id || !canManageMembers) return;
        setDeleteProjectBusy(true);
        setMoveError(null);
        try {
            await deleteLifeProject(id);
            setPanelOpen(false);
            setPanelProjectId(null);
            setPanelProjectBootstrap(null);
            removeUserLifeProject(id);
        } catch (e) {
            setMoveError(e instanceof Error ? e.message : 'Não foi possível excluir o projeto.');
        } finally {
            setDeleteProjectBusy(false);
            void onRefresh();
        }
    }, [panelProjectId, canManageMembers, onRefresh, removeUserLifeProject]);

    if (showSkeleton) {
        return (
            <TarefasPageShell className="tarefas-page--projetos">
                <TarefasPageSkeleton />
            </TarefasPageShell>
        );
    }

    if (error || !data) {
        return (
            <TarefasPageShell className="tarefas-page--projetos">
                <p role="alert">{error ?? 'Sem dados'}</p>
            </TarefasPageShell>
        );
    }

    return (
        <TarefasPageShell className="tarefas-page--projetos tarefas-page--projetos-board">
            <div className="tarefas-page__inner tarefas-projetos-hub tarefas-projetos-hub--kanban-only">
                <ProjetoHubAnalytics projects={displayProjects} onOpenProject={openProject} />
                <div className="tarefas-projetos-hub__board-wrap">
                    {moveError ? (
                        <p className="tarefas-projetos-hub__move-error" role="alert">
                            {moveError}
                        </p>
                    ) : null}
                    <ProjetoKanbanBoard
                        projects={displayProjects}
                        createBusy={createBusy}
                        onOpenProject={openProject}
                        onCreateInColumn={onCreateInColumn}
                        onMoveProject={onMoveProject}
                    />
                </div>
            </div>

            {panelProject ? (
                <ProjetoDetailPanel
                    project={panelProject}
                    tasks={panelTasks}
                    open={panelOpen}
                    onClose={() => setPanelOpen(false)}
                    inviteBusy={inviteBusy}
                    onInvite={onInvite}
                    inviteError={inviteError}
                    onRemoveMember={canManageMembers ? onRemoveMember : undefined}
                    canManageMembers={canManageMembers}
                    onOpenTask={modals.openEdit}
                    onCreateTask={onCreateTask}
                    onSaved={onRefresh}
                    savedTagOptions={savedTagOptions}
                    onPersistTagLabel={onPersistTagLabel}
                    canDeleteProject={canManageMembers}
                    onDeleteProject={onDeleteProject}
                    deleteProjectBusy={deleteProjectBusy}
                />
            ) : null}

            <TaskDetailModal
                open={modals.createOpen}
                task={editing}
                categories={categories}
                createDefaults={modals.createDefaults}
                onClose={modals.closeModal}
                onSaved={onRefresh}
            />
        </TarefasPageShell>
    );
}