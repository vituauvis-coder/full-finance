/** Tipos de meta — paridade com objetivos legados (GOAL_TYPES / Swift). */
export const GOAL_TYPES = {
    viagem: { label: 'Viagem', emoji: '✈️', accent: '#5b8def' },
    casa: { label: 'Casa/Imóvel', emoji: '🏠', accent: '#c4956a' },
    veiculo: { label: 'Veículo', emoji: '🚗', accent: '#6b9e78' },
    educacao: { label: 'Educação', emoji: '📚', accent: '#9b7ed8' },
    saude: { label: 'Saúde', emoji: '💚', accent: '#5cb88a' },
    aposentadoria: { label: 'Aposentadoria', emoji: '☀️', accent: '#e0a84a' },
    emergencia: { label: 'Reserva', emoji: '🛡️', accent: '#7a8f9e' },
    outro: { label: 'Outro', emoji: '✨', accent: '#8e8e93' }
};

export const GOAL_TYPE_KEYS = Object.keys(GOAL_TYPES);

export function normalizeGoalTypeKey(raw) {
    const k = String(raw ?? 'outro').trim();
    return GOAL_TYPE_KEYS.includes(k) ? k : 'outro';
}

export function goalTypeMeta(raw) {
    return GOAL_TYPES[normalizeGoalTypeKey(raw)];
}