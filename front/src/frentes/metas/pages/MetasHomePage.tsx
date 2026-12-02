import { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useFinanceData } from '../../../app/FinanceDataProvider';
import { MetasPageSkeleton } from '../../../components/skeleton/MetasPageSkeleton';
import { useFinanceShellVeil } from '../../../hooks/useFinanceShellVeil';
import { useConfirm } from '../../../components/ui/confirm';
import type { LifeGoal } from '../types';
import {
    filterMetasByYear,
    metasCategoryCounts,
    metasKpiCounts,
    normalizeMetaGoal
} from '../domain/metasDashboard';
import {
    useMetasHeaderRegistration,
    useMetasHeaderWorkspaceRegistration
} from '../context/MetasHeaderSlotContext';
import { useMetasModals } from '../hooks/useMetasModals';
import { useMetasWorkspace } from '../hooks/useMetasWorkspace';
import { deleteGoal } from '../api/goals';
import { MetasPageShell } from '../components/MetasPageShell';
import { MetaFormModal } from '../components/MetaFormModal';
import { MetasInsightsRow } from '../components/MetasInsightsRow';
import { MetasKanbanView } from '../components/MetasKanbanView';
import { MetasKpiStrip } from '../components/MetasKpiStrip';
import { MetasListView } from '../components/MetasListView';
import { MetasMatrixView } from '../components/MetasMatrixView';
import { MetasToolbar } from '../components/MetasToolbar';
import '../styles/metas.css';

export function MetasHomePage() {
    const { data, error, refresh } = useFinanceData();
    const showSkeleton = useFinanceShellVeil('metas');
    const navigate = useNavigate();
    const modals = useMetasModals();
    const { confirm } = useConfirm();
    const workspace = useMetasWorkspace();

    const goalsRaw = useMemo(() => (data?.userGoals ?? []) as LifeGoal[], [data?.userGoals]);
    const goalsYear = useMemo(
        () => filterMetasByYear(goalsRaw.map((g) => normalizeMetaGoal(g, workspace.year)), workspace.year),
        [goalsRaw, workspace.year]
    );
    const kpis = useMemo(() => metasKpiCounts(goalsYear), [goalsYear]);
    const categoryCounts = useMemo(() => metasCategoryCounts(goalsYear), [goalsYear]);

    const filteredGoals = useMemo(() => {
        if (workspace.categoryFilter === 'todas') return goalsYear;
        return goalsYear.filter((g) => normalizeMetaGoal(g).lifeCategory === workspace.categoryFilter);
    }, [goalsYear, workspace.categoryFilter]);

    const editing = modals.editingId ? goalsRaw.find((g) => g.id === modals.editingId) ?? null : null;

    const onRefresh = useCallback(async () => {
        await refresh();
    }, [refresh]);

    const headerWorkspace = useMemo(
        () => ({
            year: workspace.year,
            setYear: workspace.setYear,
            yearOptions: workspace.yearOptions,
            onRefresh: () => void onRefresh()
        }),
        [workspace.year, workspace.setYear, workspace.yearOptions, onRefresh]
    );

    useMetasHeaderRegistration(modals.openCreate);
    useMetasHeaderWorkspaceRegistration(headerWorkspace);

    const onDelete = useCallback(
        async (id: string) => {
            const goal = goalsRaw.find((g) => g.id === id);
            const ok = await confirm({
                title: 'Excluir meta',
                message: goal ? `Remover «${goal.name}»?` : 'Remover esta meta?',
                confirmLabel: 'Excluir',
                tone: 'danger'
            });
            if (!ok) return;
            await deleteGoal(id);
            await onRefresh();
        },
        [confirm, goalsRaw, onRefresh]
    );

    const onOpenGoal = useCallback(
        (id: string) => {
            navigate(`/metas/${id}`);
        },
        [navigate]
    );

    if (showSkeleton) {
        return (
            <MetasPageShell>
                <MetasPageSkeleton />
            </MetasPageShell>
        );
    }

    if (error || !data) {
        return (
            <MetasPageShell>
                <p role="alert">{error ?? 'Sem dados'}</p>
            </MetasPageShell>
        );
    }

    return (
        <MetasPageShell>
            <div className="metas-page__inner metas-page__inner--dashboard">
                <MetasKpiStrip
                    total={kpis.total}
                    emAndamento={kpis.em_andamento}
                    concluidas={kpis.concluida}
                    planejadas={kpis.planejada}
                />
                <MetasInsightsRow goals={goalsYear} />
                <MetasToolbar
                    categoryFilter={workspace.categoryFilter}
                    categoryCounts={categoryCounts}
                    totalInYear={goalsYear.length}
                    viewMode={workspace.viewMode}
                    onCategoryChange={workspace.setCategoryFilter}
                    onViewChange={workspace.setViewMode}
                />
                {workspace.viewMode === 'matriz' ? (
                    <MetasMatrixView goals={filteredGoals} categoryFilter={workspace.categoryFilter} onOpenGoal={onOpenGoal} />
                ) : null}
                {workspace.viewMode === 'lista' ? <MetasListView goals={filteredGoals} onOpen={onOpenGoal} /> : null}
                {workspace.viewMode === 'kanban' ? <MetasKanbanView goals={filteredGoals} onOpen={onOpenGoal} /> : null}
            </div>
            <MetaFormModal
                open={modals.createOpen}
                goal={editing}
                defaultYear={workspace.year}
                yearOptions={workspace.yearOptions}
                accounts={data.userAccounts}
                onClose={modals.closeModal}
                onSaved={onRefresh}
                onDelete={editing ? () => void onDelete(editing.id) : undefined}
            />
        </MetasPageShell>
    );
}