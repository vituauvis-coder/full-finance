export const META_STATUSES = {
    planejada: { label: 'Planejadas' },
    em_andamento: { label: 'Em andamento' },
    concluida: { label: 'Concluídas' }
};

export const META_STATUS_KEYS = Object.keys(META_STATUSES);

export function normalizeMetaStatus(raw) {
    const k = String(raw ?? 'em_andamento').trim();
    return META_STATUS_KEYS.includes(k) ? k : 'em_andamento';
}

export function clampProgressPercent(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return 0;
    return Math.min(100, Math.max(0, n));
}

export function inferStatusFromProgress(progressPercent, explicitStatus) {
    const status = normalizeMetaStatus(explicitStatus);
    if (status === 'concluida' || status === 'planejada') return status;
    const p = clampProgressPercent(progressPercent);
    if (p >= 100) return 'concluida';
    if (p <= 0 && status === 'planejada') return 'planejada';
    return 'em_andamento';
}