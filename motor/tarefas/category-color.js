const HEX = /^#[0-9a-fA-F]{6}$/;

export function normalizeCategoryColor(raw, fallback = '#a8a8ad') {
    const s = String(raw ?? '').trim();
    if (HEX.test(s)) return s.toLowerCase();
    return fallback;
}

export function slugifyCategoryLabel(label) {
    const base = String(label ?? '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 36);
    return base || 'area';
}