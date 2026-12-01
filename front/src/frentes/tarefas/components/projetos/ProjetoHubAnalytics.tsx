import { useMemo, type CSSProperties } from 'react';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import {
    summarizeProjetosHub,
    formatProjetoDueShort,
    projetoDueUrgency
} from '../../domain/projetosHubStats';
import { normalizeProjectBoardStatus, projectBoardAccent } from '../../domain/projectBoard';
import { projectCompletionPct } from '../../domain/projectMeta';
import type { LifeProject } from '../../types';
import { ProjetoPhaseDonut } from './ProjetoPhaseDonut';

type Props = {
    projects: LifeProject[];
    onOpenProject: (id: string) => void;
};

export function ProjetoHubAnalytics({ projects, onOpenProject }: Props) {
    const stats = useMemo(() => summarizeProjetosHub(projects), [projects]);

    return (
        <section className="projetos-hub-analytics" aria-label="Resumo dos projetos">
            <div className="projetos-hub-analytics__layout">
                <ProjetoPhaseDonut byPhase={stats.byPhase} totalProjects={stats.projectCount} />

                <div className="projetos-hub-analytics__stats-panel">
                    <header className="projetos-hub-analytics__stats-head">
                        <span className="projetos-hub-analytics__stats-kicker">Indicadores</span>
                    </header>
                    <ul className="projetos-hub-analytics__stat-grid" aria-label="Indicadores">
                    <StatCard
                        icon="view_kanban"
                        label="Projetos ativos"
                        value={String(stats.projectCount)}
                        accent="var(--tarefas-accent)"
                    />
                    <StatCard
                        icon="checklist"
                        label="Tarefas"
                        value={String(stats.taskCount)}
                        accent="var(--dash-chart-gain, #5ec992)"
                    />
                    <StatCard
                        icon="donut_large"
                        label="Conclusão média"
                        value={`${stats.avgCompletionPct}%`}
                        accent="var(--dash-chart-gain, #2ec4b6)"
                        meter={stats.avgCompletionPct}
                    />
                    <StatCard
                        icon="event"
                        label="Prazo em 14 dias"
                        value={String(stats.dueSoon.length)}
                        accent="var(--tarefas-accent)"
                        highlight={stats.dueSoon.length > 0}
                    />
                    <StatCard
                        icon="warning"
                        label="Atrasados"
                        value={String(stats.overdue.length)}
                        accent="#e05252"
                        highlight={stats.overdue.length > 0}
                    />
                    </ul>
                </div>
            </div>

            {(stats.dueSoon.length > 0 || stats.overdue.length > 0) && (
                <DueRail dueSoon={stats.dueSoon} overdue={stats.overdue} onOpenProject={onOpenProject} />
            )}
        </section>
    );
}

function StatCard({
    icon,
    label,
    value,
    accent,
    meter,
    highlight
}: {
    icon: string;
    label: string;
    value: string;
    accent: string;
    meter?: number;
    highlight?: boolean;
}) {
    return (
        <li
            className={`projetos-hub-analytics__stat${highlight ? ' projetos-hub-analytics__stat--highlight' : ''}`}
            style={{ '--stat-accent': accent } as CSSProperties}
        >
            <span className="projetos-hub-analytics__stat-well" aria-hidden>
                <MaterialIcon name={icon} variant="app" opticalSize={22} />
            </span>
            <div className="projetos-hub-analytics__stat-body">
                <span className="projetos-hub-analytics__stat-value">{value}</span>
                <span className="projetos-hub-analytics__stat-label">{label}</span>
                {meter !== undefined ? (
                    <span className="projetos-hub-analytics__stat-meter" aria-hidden>
                        <span style={{ width: `${Math.min(100, Math.max(0, meter))}%` }} />
                    </span>
                ) : null}
            </div>
        </li>
    );
}

function DueRail({
    dueSoon,
    overdue,
    onOpenProject
}: {
    dueSoon: LifeProject[];
    overdue: LifeProject[];
    onOpenProject: (id: string) => void;
}) {
    const items = [...overdue, ...dueSoon].slice(0, 8);
    return (
        <div className="projetos-hub-analytics__due">
            <span className="projetos-hub-analytics__due-title">
                <MaterialIcon name="schedule" variant="app" opticalSize={17} />
                Prazos em foco
            </span>
            <ul className="projetos-hub-analytics__due-list">
                {items.map((p) => (
                    <DueChip key={p.id} project={p} onOpen={() => onOpenProject(p.id)} />
                ))}
            </ul>
        </div>
    );
}

function DueChip({ project, onOpen }: { project: LifeProject; onOpen: () => void }) {
    const due = formatProjetoDueShort(project.dueDate);
    const urgency = projetoDueUrgency(project.dueDate);
    const pct = projectCompletionPct(project);
    const phase = normalizeProjectBoardStatus(project.boardStatus);

    return (
        <li>
            <button
                type="button"
                className={`projetos-hub-analytics__due-chip projetos-hub-analytics__due-chip--${urgency ?? 'ok'}`}
                style={{ '--projetos-due-accent': projectBoardAccent(phase) } as CSSProperties}
                onClick={onOpen}
            >
                <span className="projetos-hub-analytics__due-chip-title">{project.title}</span>
                <span className="projetos-hub-analytics__due-chip-meta">
                    {due}
                    <span>{pct}%</span>
                </span>
            </button>
        </li>
    );
}