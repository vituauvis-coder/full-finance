export type MetaLifeCategory = 'pessoal' | 'hobbies' | 'saude' | 'trabalho' | 'academico';

export type MetaQuadrant = 'urgent_important' | 'important' | 'urgent' | 'later';

export type MetaStatus = 'planejada' | 'em_andamento' | 'concluida';

export type MetaGoalKind = 'fazer_algo' | 'contagem' | 'juntar_dinheiro' | 'lista_desejos';

export type MetaViewMode = 'matriz' | 'lista' | 'kanban';

export type MetaTask = {
    id: string;
    title: string;
    done: boolean;
};

export type LifeGoal = {
    id: string;
    userId?: string;
    name: string;
    targetAmount: number;
    currentAmount: number;
    goalType?: string;
    linkedAccountIds: string[];
    lifeCategory: MetaLifeCategory | string;
    quadrant: MetaQuadrant | string;
    progressPercent: number;
    status: MetaStatus | string;
    goalYear: number;
    description?: string;
    obstacles: string[];
    tasks: MetaTask[];
    targetDeadline?: string | null;
    quarter?: string;
    goalKind: MetaGoalKind | string;
    goalIcon?: string;
};