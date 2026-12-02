import type { LifeTaskCategory } from '../../tarefas/types';
import { META_CATEGORIES } from './metaCategories';

/** Todas as categorias de vida (usuário + fixas de módulo), na mesma ordem de Tarefas. */
export function metasPilarCategories(categories: LifeTaskCategory[]): LifeTaskCategory[] {
    return categories;
}

export function metaCategoryDisplay(
    slug: string,
    categories?: LifeTaskCategory[]
): { label: string; color: string } {
    const fromUser = categories?.find((c) => c.slug === slug);
    if (fromUser) return { label: fromUser.label, color: fromUser.color };
    const builtIn = META_CATEGORIES[slug as keyof typeof META_CATEGORIES];
    if (builtIn) return { label: builtIn.label, color: builtIn.color };
    return { label: slug, color: '#a8a8ad' };
}