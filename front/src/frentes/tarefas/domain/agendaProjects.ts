import { addDays, parseLocalDate, toDateKey } from './tarefasAgenda';
import { normalizeProjectBoardStatus } from './projectBoard';
import type { LifeProject, ProjectBoardStatus } from '../types';

export type AgendaProjectSpan = {
    project: LifeProject;
    startKey: string;
    endKey: string;
};

const ONGOING_PHASES: ProjectBoardStatus[] = ['in_progress', 'review'];

export function projetosEmAndamento(projects: LifeProject[], limit = 8): LifeProject[] {
    return projects
        .filter((p) => !p.archived)
        .filter((p) => ONGOING_PHASES.includes(normalizeProjectBoardStatus(p.boardStatus)))
        .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
        .slice(0, limit);
}

function projectDateSpan(project: LifeProject): { startKey: string; endKey: string } | null {
    const startRaw = project.startDate ? String(project.startDate).trim().slice(0, 10) : '';
    const endRaw = project.dueDate ? String(project.dueDate).trim().slice(0, 10) : '';
    const startOk = /^\d{4}-\d{2}-\d{2}$/.test(startRaw);
    const endOk = /^\d{4}-\d{2}-\d{2}$/.test(endRaw);
    if (startOk && endOk) {
        if (startRaw > endRaw) return { startKey: endRaw, endKey: startRaw };
        return { startKey: startRaw, endKey: endRaw };
    }
    if (startOk) return { startKey: startRaw, endKey: startRaw };
    if (endOk) return { startKey: endRaw, endKey: endRaw };
    return null;
}

export function agendaProjectSpans(projects: LifeProject[], visibleDayKeys: string[]): AgendaProjectSpan[] {
    const vis = new Set(visibleDayKeys);
    const spans: AgendaProjectSpan[] = [];
    for (const project of projects) {
        if (project.archived) continue;
        const range = projectDateSpan(project);
        if (!range) continue;
        const keys = dateKeysInclusive(range.startKey, range.endKey);
        if (!keys.some((k) => vis.has(k))) continue;
        spans.push({ project, startKey: range.startKey, endKey: range.endKey });
    }
    spans.sort((a, b) => a.startKey.localeCompare(b.startKey) || a.project.title.localeCompare(b.project.title, 'pt-BR'));
    return spans;
}

/** Recorte do intervalo do projeto nos dias visíveis da grade (índices 0…n-1). */
export function projectBarInWeek(
    span: AgendaProjectSpan,
    dayKeys: string[]
): { startIdx: number; endIdx: number } | null {
    if (!dayKeys.length) return null;
    const weekStart = dayKeys[0];
    const weekEnd = dayKeys[dayKeys.length - 1];
    if (span.endKey < weekStart || span.startKey > weekEnd) return null;
    const visStart = span.startKey < weekStart ? weekStart : span.startKey;
    const visEnd = span.endKey > weekEnd ? weekEnd : span.endKey;
    const startIdx = dayKeys.indexOf(visStart);
    const endIdx = dayKeys.indexOf(visEnd);
    if (startIdx < 0 || endIdx < 0) return null;
    return { startIdx, endIdx };
}

export function projectDaySegment(
    dayKey: string,
    startKey: string,
    endKey: string
): 'none' | 'single' | 'start' | 'middle' | 'end' {
    if (dayKey < startKey || dayKey > endKey) return 'none';
    if (startKey === endKey) return 'single';
    if (dayKey === startKey) return 'start';
    if (dayKey === endKey) return 'end';
    return 'middle';
}

const AGENDA_PERIOD_MONTH = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'] as const;

/** Uma data no padrão DD/mmm/AA (ex.: 30/out/25). */
export function formatAgendaPeriodKey(key: string): string {
    const d = parseLocalDate(key);
    const dd = String(d.getDate()).padStart(2, '0');
    const yy = String(d.getFullYear() % 100).padStart(2, '0');
    return `${dd}/${AGENDA_PERIOD_MONTH[d.getMonth()]}/${yy}`;
}

/** Período compacto na grade (espelha o papel do horário nas tarefas). */
export function formatAgendaProjectPeriod(startKey: string, endKey: string): string {
    const a = formatAgendaPeriodKey(startKey);
    if (startKey === endKey) return a;
    return `${a} – ${formatAgendaPeriodKey(endKey)}`;
}

export function formatAgendaProjectPeriodFromProject(project: LifeProject): string | null {
    const range = projectDateSpan(project);
    if (!range) return null;
    if (range.startKey === range.endKey) {
        return formatAgendaPeriodKey(range.startKey);
    }
    return formatAgendaProjectPeriod(range.startKey, range.endKey);
}

export function dateKeysInclusive(startKey: string, endKey: string): string[] {
    const out: string[] = [];
    let d = parseLocalDate(startKey);
    const end = parseLocalDate(endKey);
    for (let i = 0; i < 400; i++) {
        const key = toDateKey(d);
        out.push(key);
        if (key === toDateKey(end)) break;
        d = addDays(d, 1);
    }
    return out;
}