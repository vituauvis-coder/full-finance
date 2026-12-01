export const PROJECT_BOARD_COLUMNS = {
    backlog: { label: 'Backlog', short: 'Backlog', accent: '#a8a8ad' },
    in_progress: { label: 'Em andamento', short: 'Andamento', accent: '#6c8cff' },
    review: { label: 'Revisão', short: 'Revisão', accent: '#e8c547' },
    done: { label: 'Concluído', short: 'Feito', accent: '#5ec992' },
    archived: { label: 'Arquivo', short: 'Arquivo', accent: '#8b8b90' }
};

export const PROJECT_BOARD_KEYS = Object.keys(PROJECT_BOARD_COLUMNS);

export function normalizeProjectBoardStatus(raw) {
    const k = String(raw ?? 'backlog').trim();
    return PROJECT_BOARD_KEYS.includes(k) ? k : 'backlog';
}

export function projectBoardLabel(raw) {
    return PROJECT_BOARD_COLUMNS[normalizeProjectBoardStatus(raw)].label;
}

export function projectBoardAccent(raw) {
    return PROJECT_BOARD_COLUMNS[normalizeProjectBoardStatus(raw)].accent;
}

export const PROJECT_ROLES = {
    owner: { label: 'Dono' },
    editor: { label: 'Editor' },
    viewer: { label: 'Visualização' }
};

export const PROJECT_ROLE_KEYS = Object.keys(PROJECT_ROLES);

export function normalizeProjectRole(raw) {
    const k = String(raw ?? 'editor').trim();
    return PROJECT_ROLE_KEYS.includes(k) ? k : 'editor';
}

export function normalizeProjectPriority(raw) {
    const k = String(raw ?? 'media').trim();
    return ['baixa', 'media', 'alta'].includes(k) ? k : 'media';
}