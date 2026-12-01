export type LifeTaskCategory = {
    id: string;
    slug: string;
    label: string;
    color: string;
    sortOrder: number;
    /** Slugs `mod_projetos` / `mod_viagens` vêm do backend. */
};

export type LifeTaskSource = 'life' | 'trip_checklist' | 'google_calendar';

export type TarefaLifeCategory = string;

export type TarefaStatus = 'a_fazer' | 'agora' | 'feita' | 'nao';

export type TarefaPriority = 'nenhuma' | 'baixa' | 'media' | 'alta';

export type TarefaViewMode = 'lista' | 'board';

export type TarefaSubtask = {
    id: string;
    title: string;
    done: boolean;
};

export type ProjectBoardStatus = 'backlog' | 'in_progress' | 'review' | 'done' | 'archived';

export type LifeProjectMember = {
    id: string;
    userId: string;
    role: string;
    name?: string | null;
    email?: string | null;
    profilePhotoURL?: string | null;
};

export type LifeProject = {
    id: string;
    userId: string;
    title: string;
    description?: string | null;
    priority: 'baixa' | 'media' | 'alta' | string;
    accentColor: string;
    startDate?: string | null;
    dueDate?: string | null;
    tags: string[];
    boardStatus?: ProjectBoardStatus | string;
    archived?: boolean;
    taskCount?: number;
    taskCountsByColumn?: Partial<Record<ProjectBoardStatus, number>>;
    members?: LifeProjectMember[];
};

export type LifeTask = {
    id: string;
    userId?: string;
    title: string;
    categoryId?: string | null;
    categoryLabel?: string | null;
    categoryColor?: string | null;
    lifeCategory: TarefaLifeCategory | string;
    status: TarefaStatus | string;
    priority: TarefaPriority | string;
    description?: string;
    subtasks: TarefaSubtask[];
    startDate?: string | null;
    dueDate?: string | null;
    dueTimeStart?: string | null;
    dueTimeEnd?: string | null;
    recurrenceRule?: string | null;
    pinned?: boolean;
    subtasksDone?: number;
    subtasksTotal?: number;
    projectId?: string | null;
    projectBoardStatus?: ProjectBoardStatus | string | null;
    taskSource?: LifeTaskSource;
    tripId?: string | null;
    tripTitle?: string | null;
    /** Blocos de reunião ocupada (Google) — só grade, sem lista/check. */
    agendaDisplay?: 'meeting_lock' | 'google_event' | 'google_task';
    /** Nome ou id do calendário Google (para ícone / tooltip). */
    googleCalendarLabel?: string;
};