export const TASK_STATUSES = {
    a_fazer: { label: 'A fazer' },
    agora: { label: 'Agora' },
    feita: { label: 'Feita' },
    nao: { label: 'Não' }
};

export const TASK_STATUS_KEYS = Object.keys(TASK_STATUSES);

export function normalizeTaskStatus(raw) {
    const k = String(raw ?? 'a_fazer').trim();
    return TASK_STATUS_KEYS.includes(k) ? k : 'a_fazer';
}

export function taskStatusLabel(raw) {
    return TASK_STATUSES[normalizeTaskStatus(raw)].label;
}