import { META_CATEGORIES, META_CATEGORY_KEYS, normalizeMetaCategory } from './goal-categories.js';
import { clampProgressPercent, normalizeMetaStatus } from './goal-lifecycle.js';
import { normalizeMetaQuadrant } from './goal-quadrants.js';
import { goalProgressPercent } from './goal-progress.js';

function goalYear(goal, fallbackYear) {
    const y = Number(goal?.goalYear ?? goal?.goal_year);
    return Number.isFinite(y) && y > 1970 ? y : fallbackYear;
}

function goalProgress(goal) {
    const explicit = goal?.progressPercent ?? goal?.progress_percent;
    if (explicit != null && explicit !== '') {
        return clampProgressPercent(explicit);
    }
    const target = Number(goal?.targetAmount) || 0;
    const current = Number(goal?.currentAmount) || 0;
    if (target > 0) return goalProgressPercent(current, target);
    return 0;
}

export function normalizeMetaGoal(goal, fallbackYear = new Date().getFullYear()) {
    if (!goal) return goal;
    const progressPercent = goalProgress(goal);
    return {
        ...goal,
        lifeCategory: normalizeMetaCategory(goal.lifeCategory ?? goal.life_category),
        quadrant: normalizeMetaQuadrant(goal.quadrant),
        status: normalizeMetaStatus(goal.status),
        progressPercent,
        goalYear: goalYear(goal, fallbackYear)
    };
}

export function filterMetasByYear(goals, year) {
    return (goals ?? []).filter((g) => goalYear(g, year) === year);
}

export function metasKpiCounts(goals) {
    const list = goals ?? [];
    let planejada = 0;
    let em_andamento = 0;
    let concluida = 0;
    for (const g of list) {
        const n = normalizeMetaGoal(g);
        if (n.status === 'concluida') concluida += 1;
        else if (n.status === 'planejada') planejada += 1;
        else em_andamento += 1;
    }
    return {
        total: list.length,
        planejada,
        em_andamento,
        concluida
    };
}

export function metasCategoryCounts(goals) {
    const counts = Object.fromEntries(META_CATEGORY_KEYS.map((k) => [k, 0]));
    for (const g of goals ?? []) {
        const cat = normalizeMetaCategory(normalizeMetaGoal(g).lifeCategory);
        counts[cat] = (counts[cat] ?? 0) + 1;
    }
    return counts;
}

export function metasAverageProgress(goals) {
    const list = goals ?? [];
    if (!list.length) return 0;
    const sum = list.reduce((acc, g) => acc + goalProgress(normalizeMetaGoal(g)), 0);
    return sum / list.length;
}

/** Fatias do donut: valor = contagem por categoria (só categorias com meta). */
export function metasDonutSlices(goals) {
    const counts = metasCategoryCounts(goals);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    if (!total) return [];
    return META_CATEGORY_KEYS.filter((k) => counts[k] > 0).map((k) => ({
        key: k,
        label: META_CATEGORIES[k].label,
        color: META_CATEGORIES[k].color,
        count: counts[k],
        fraction: counts[k] / total
    }));
}

export function metasCategoryProgressBars(goals) {
    const buckets = Object.fromEntries(META_CATEGORY_KEYS.map((k) => [k, []]));
    for (const g of goals ?? []) {
        const n = normalizeMetaGoal(g);
        buckets[n.lifeCategory].push(n.progressPercent);
    }
    return META_CATEGORY_KEYS.map((k) => {
        const arr = buckets[k];
        const avg = arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
        return {
            key: k,
            label: META_CATEGORIES[k].label,
            color: META_CATEGORIES[k].color,
            percent: avg,
            count: arr.length
        };
    }).filter((row) => row.count > 0);
}

export function metasByQuadrant(goals, categoryFilter = 'todas') {
    const buckets = Object.fromEntries(
        ['urgent_important', 'important', 'urgent', 'later'].map((k) => [k, []])
    );
    for (const g of goals ?? []) {
        const n = normalizeMetaGoal(g);
        if (categoryFilter !== 'todas' && n.lifeCategory !== categoryFilter) continue;
        buckets[n.quadrant].push(n);
    }
    for (const key of Object.keys(buckets)) {
        buckets[key].sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR'));
    }
    return buckets;
}