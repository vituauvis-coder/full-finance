export const META_CATEGORIES = {
    pessoal: { label: 'Pessoal', color: '#a8a8ad' },
    hobbies: { label: 'Hobbies', color: '#e879a8' },
    saude: { label: 'Saúde', color: '#e8c547' },
    trabalho: { label: 'Trabalho', color: '#a78bfa' },
    academico: { label: 'Acadêmico', color: '#5b9fd4' }
};

export const META_CATEGORY_KEYS = Object.keys(META_CATEGORIES);

export function normalizeMetaCategory(raw) {
    const k = String(raw ?? 'pessoal').trim();
    if (META_CATEGORY_KEYS.includes(k)) return k;
    if (/^[a-z][a-z0-9_]{0,31}$/.test(k)) return k;
    return 'pessoal';
}

export function metaCategoryMeta(raw) {
    const k = normalizeMetaCategory(raw);
    if (META_CATEGORIES[k]) return META_CATEGORIES[k];
    return { label: k, color: '#a8a8ad' };
}

/** Legado financeiro → categoria da matriz. */
export function metaCategoryFromLegacyGoalType(goalType) {
    const t = String(goalType ?? '').trim();
    if (t === 'educacao') return 'academico';
    if (t === 'saude') return 'saude';
    if (t === 'viagem') return 'hobbies';
    return 'pessoal';
}