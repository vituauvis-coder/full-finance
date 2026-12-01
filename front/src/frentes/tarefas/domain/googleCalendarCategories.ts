import { GOOGLE_CAL_AREA_CALENDAR_PREFIX } from '@motor/tarefas/google-calendar-keys.js';
import { displayGoogleCalendarName, humanCalendarLabel } from '@motor/tarefas/google-agenda-classify.js';
import { findCategoryByKind } from './fixedCategories';
import type { LifeTaskCategory } from '../types';

export type GoogleCalendarAreaMap = Record<string, string>;

export function trabalhoCategory(categories: LifeTaskCategory[]): LifeTaskCategory | undefined {
    return categories.find((c) => c.slug === 'mod_trabalho');
}

export function categoryById(categories: LifeTaskCategory[], categoryId: string): LifeTaskCategory | null {
    return categories.find((c) => c.id === categoryId) ?? null;
}

export function resolveGoogleEventCategory(
    calendarId: string,
    calendarSummary: string | null | undefined,
    categories: LifeTaskCategory[],
    calendarAreaMap: GoogleCalendarAreaMap = {}
): LifeTaskCategory | null {
    const mappedId = calendarAreaMap[calendarId];
    if (mappedId) {
        const hit = categoryById(categories, mappedId);
        if (hit) return hit;
    }
    return inferGoogleCalendarCategory(calendarSummary, categories);
}

export { displayGoogleCalendarName };

export function inferGoogleCalendarCategory(
    calendarSummary: string | null | undefined,
    categories: LifeTaskCategory[]
): LifeTaskCategory | null {
    const human = humanCalendarLabel(calendarSummary ?? '');
    if (!human) return null;
    const needle = human.trim().toLowerCase();

    const exact = categories.find((c) => c.label.trim().toLowerCase() === needle);
    if (exact) return exact;

    if (human.startsWith(GOOGLE_CAL_AREA_CALENDAR_PREFIX)) {
        const areaLabel = human.slice(GOOGLE_CAL_AREA_CALENDAR_PREFIX.length).trim().toLowerCase();
        const fromExport = categories.find((c) => c.label.trim().toLowerCase() === areaLabel);
        if (fromExport) return fromExport;
    }

    if (/^projetos?$/i.test(human)) {
        const p = findCategoryByKind(categories, 'projetos');
        if (p) return p;
    }
    if (/^viagens?$/i.test(human)) {
        const v = findCategoryByKind(categories, 'viagens');
        if (v) return v;
    }
    if (/^trabalho$|^reuni/i.test(human)) {
        const t = trabalhoCategory(categories);
        if (t) return t;
    }

    const partial = categories.find((c) => {
        const lab = c.label.trim().toLowerCase();
        return lab.length > 2 && (needle.includes(lab) || lab.includes(needle));
    });
    return partial ?? null;
}