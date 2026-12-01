export {
    FIXED_TASK_CATEGORIES,
    fixedCategoryKind,
    isFixedTaskCategorySlug
} from '@motor/tarefas/fixed-categories.js';

import {
    FIXED_TASK_CATEGORIES,
    fixedCategoryKind,
    isFixedTaskCategorySlug
} from '@motor/tarefas/fixed-categories.js';
import type { LifeTask, LifeTaskCategory } from '../types';

export type TarefasFixedCategoryKind = 'projetos' | 'viagens' | 'trabalho';

export function isFixedLifeTaskCategory(cat: LifeTaskCategory): boolean {
    return isFixedTaskCategorySlug(cat.slug);
}

/** Só na agenda (Google); não aparece como coluna em Suas tarefas. */
export function isAgendaOnlyTaskCategory(cat: LifeTaskCategory): boolean {
    return cat.slug === 'mod_trabalho';
}

export function lifeTaskCategoryKind(cat: LifeTaskCategory): TarefasFixedCategoryKind | 'user' {
    const k = fixedCategoryKind(cat.slug);
    return k ?? 'user';
}

export function findCategoryByKind(
    categories: LifeTaskCategory[],
    kind: TarefasFixedCategoryKind
): LifeTaskCategory | undefined {
    return categories.find((c) => fixedCategoryKind(c.slug) === kind);
}

export function sortTarefasCategories(categories: LifeTaskCategory[]): LifeTaskCategory[] {
    return [...categories].sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label, 'pt-BR'));
}

const SYNTHETIC_FIXED_PREFIX = '__fixed__';

export function isSyntheticFixedCategoryId(id: string): boolean {
    return id.startsWith(SYNTHETIC_FIXED_PREFIX);
}

/** Garante Projetos/Viagens na UI mesmo antes do próximo refresh do /api/data. */
export function mergeFixedTaskCategories(categories: LifeTaskCategory[]): LifeTaskCategory[] {
    const slugs = new Set(categories.map((c) => c.slug));
    const merged = [...categories];
    for (const def of FIXED_TASK_CATEGORIES) {
        if (slugs.has(def.slug)) continue;
        merged.push({
            id: `${SYNTHETIC_FIXED_PREFIX}${def.slug}`,
            slug: def.slug,
            label: def.label,
            color: def.color,
            sortOrder: def.sortOrder
        });
    }
    return sortTarefasCategories(merged);
}