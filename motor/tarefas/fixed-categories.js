/** Áreas sincronizadas com outros módulos — não removíveis pelo usuário. */
export const FIXED_TASK_CATEGORIES = [
    { slug: 'mod_projetos', label: 'Projetos', color: '#6c8cff', sortOrder: -20 },
    { slug: 'mod_viagens', label: 'Viagens', color: '#3ecfb2', sortOrder: -19 },
    /** Ocupação de agenda (Google) — só na grade, não vira tarefa no quadro. */
    { slug: 'mod_trabalho', label: 'Trabalho', color: '#8b93a8', sortOrder: -18 }
];

const FIXED_SLUGS = new Set(FIXED_TASK_CATEGORIES.map((c) => c.slug));

export function isFixedTaskCategorySlug(slug) {
    return FIXED_SLUGS.has(String(slug ?? '').trim());
}

/** @returns {'projetos' | 'viagens' | 'trabalho' | null} */
export function fixedCategoryKind(slug) {
    if (slug === 'mod_projetos') return 'projetos';
    if (slug === 'mod_viagens') return 'viagens';
    if (slug === 'mod_trabalho') return 'trabalho';
    return null;
}