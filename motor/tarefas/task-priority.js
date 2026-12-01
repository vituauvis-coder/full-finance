export const TASK_PRIORITIES = {
    nenhuma: { label: 'Nenhuma' },
    baixa: { label: 'Baixa' },
    media: { label: 'Média' },
    alta: { label: 'Alta' }
};

export const TASK_PRIORITY_KEYS = Object.keys(TASK_PRIORITIES);

export function normalizeTaskPriority(raw) {
    const k = String(raw ?? 'nenhuma').trim();
    return TASK_PRIORITY_KEYS.includes(k) ? k : 'nenhuma';
}

export function taskPriorityLabel(raw) {
    return TASK_PRIORITIES[normalizeTaskPriority(raw)].label;
}