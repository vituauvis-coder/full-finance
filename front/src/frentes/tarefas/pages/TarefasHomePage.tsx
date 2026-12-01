import { useCallback, useMemo, useState } from 'react';
import { toggleTaskDone } from '../domain/toggleTaskDone';
import { useFinanceData } from '../../../app/FinanceDataProvider';
import { TarefasPageSkeleton } from '../../../components/skeleton/TarefasPageSkeleton';
import { useFinanceShellVeil } from '../../../hooks/useFinanceShellVeil';
import type { LifeTask } from '../types';
import { useLifeTaskCategories } from '../hooks/useLifeTaskCategories';
import { findCategoryByKind, lifeTaskCategoryKind } from '../domain/fixedCategories';
import { normalizeLifeTask } from '../domain/tarefasHome';
import { filterTarefasByCategory } from '../domain/tarefasCategoryTasks';
import { findLifeTaskById } from '../domain/tarefasTaskSort';
import { useTripChecklistTasks } from '../hooks/useTripChecklistTasks';
import { useTarefasHeaderRegistration, useTarefasHeaderWorkspaceRegistration } from '../context/TarefasHeaderSlotContext';
import { useTarefasModals } from '../hooks/useTarefasModals';
import { useTarefasWorkspace } from '../hooks/useTarefasWorkspace';
import { TarefasPageShell } from '../components/TarefasPageShell';
import { TarefasToolbar } from '../components/TarefasToolbar';
import { TarefasKanbanView } from '../components/TarefasKanbanView';
import { TarefasListView } from '../components/TarefasListView';
import { TaskDetailModal } from '../components/TaskDetailModal';
import { TarefasCategoriesModal } from '../components/TarefasCategoriesModal';
import '../styles/tarefas.css';

export function TarefasHomePage() {
    const { data, error, refresh } = useFinanceData();
    const showSkeleton = useFinanceShellVeil('tarefas');
    const workspace = useTarefasWorkspace();
    const modals = useTarefasModals();
    const [areasOpen, setAreasOpen] = useState(false);
    const [toggleBusyId, setToggleBusyId] = useState<string | null>(null);

    const categories = useLifeTaskCategories();
    const tasksRaw = useMemo(() => (data?.userLifeTasks ?? []) as LifeTask[], [data?.userLifeTasks]);
    const lifeTasks = useMemo(() => tasksRaw.map(normalizeLifeTask), [tasksRaw]);
    const { trips, tripChecklistTasks, reloadTripChecklists } = useTripChecklistTasks(categories);
    const allTasks = useMemo(
        () => filterTarefasByCategory(lifeTasks, tripChecklistTasks, categories, 'todas'),
        [lifeTasks, tripChecklistTasks, categories]
    );

    const editing = useMemo(() => {
        if (!modals.editingId) return null;
        return findLifeTaskById(modals.editingId, lifeTasks, tripChecklistTasks, tasksRaw);
    }, [modals.editingId, lifeTasks, tripChecklistTasks, tasksRaw]);


    const onRefresh = useCallback(async () => {
        await refresh();
        await reloadTripChecklists();
    }, [refresh, reloadTripChecklists]);

    const openAreas = useCallback(() => {
        setAreasOpen(true);
        void refresh();
    }, [refresh]);

    useTarefasHeaderRegistration(modals.openCreate);
    useTarefasHeaderWorkspaceRegistration(
        useMemo(() => ({ onRefresh: () => void onRefresh(), onManageAreas: openAreas }), [onRefresh, openAreas])
    );

    const onOpen = useCallback((id: string) => {
        modals.openEdit(id);
    }, [modals]);

    const onToggleDone = useCallback(
        async (task: LifeTask) => {
            setToggleBusyId(task.id);
            try {
                await toggleTaskDone(task);
                await onRefresh();
            } finally {
                setToggleBusyId(null);
            }
        },
        [onRefresh]
    );

    const onCreateInColumn = useCallback(
        (categoryId: string) => {
            const cat = categories.find((c) => c.id === categoryId);
            if (!cat) {
                modals.openCreateAt({ categoryId });
                return;
            }
            const kind = lifeTaskCategoryKind(cat);
            if (kind === 'viagens') {
                modals.openCreateAt({
                    categoryId,
                    tripId: trips[0]?.id
                });
                return;
            }
            if (kind === 'projetos') {
                const projects = (data?.userLifeProjects ?? []).filter((p) => !p.archived);
                const active = projects[0];
                const projetosCat = findCategoryByKind(categories, 'projetos');
                modals.openCreateAt({
                    categoryId: projetosCat?.id ?? categoryId,
                    projectId: active?.id,
                    projectBoardStatus: 'backlog'
                });
                return;
            }
            modals.openCreateAt({ categoryId });
        },
        [categories, data?.userLifeProjects, modals, trips]
    );

    if (showSkeleton) {
        return (
            <TarefasPageShell>
                <TarefasPageSkeleton />
            </TarefasPageShell>
        );
    }

    if (error || !data) {
        return (
            <TarefasPageShell>
                <p role="alert">{error ?? 'Sem dados'}</p>
            </TarefasPageShell>
        );
    }

    return (
        <TarefasPageShell
            className={workspace.viewMode === 'lista' ? 'tarefas-page--lista' : 'tarefas-page--quadro'}
        >
            <div
                className={`tarefas-page__inner${
                    workspace.viewMode === 'lista' ? ' tarefas-page__inner--lista' : ''
                }`}
            >
                <TarefasToolbar
                    viewMode={workspace.viewMode}
                    onViewChange={workspace.setViewMode}
                    onManageAreas={openAreas}
                />
                {workspace.viewMode === 'board' ? (
                    <TarefasKanbanView
                        lifeTasks={lifeTasks}
                        tripChecklistTasks={tripChecklistTasks}
                        categories={categories}
                        categoryFilter="todas"
                        onOpen={onOpen}
                        onToggleDone={onToggleDone}
                        toggleBusyId={toggleBusyId}
                        onCreateInColumn={onCreateInColumn}
                    />
                ) : null}
                {workspace.viewMode === 'lista' ? (
                    <TarefasListView
                        tasks={allTasks}
                        categories={categories}
                        onOpen={onOpen}
                        onToggleDone={onToggleDone}
                        toggleBusyId={toggleBusyId}
                    />
                ) : null}
            </div>
            <TaskDetailModal
                open={modals.createOpen}
                task={editing}
                categories={categories}
                trips={trips}
                createDefaults={modals.createDefaults}
                onClose={modals.closeModal}
                onSaved={onRefresh}
            />
            <TarefasCategoriesModal
                open={areasOpen}
                categories={categories}
                onClose={() => setAreasOpen(false)}
                onSaved={onRefresh}
            />
        </TarefasPageShell>
    );
}