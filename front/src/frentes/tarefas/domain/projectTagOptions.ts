import type { LifeProject } from '../types';

export function mergeProjectTagOptions(catalog: string[], projects: LifeProject[]): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    const push = (raw: string) => {
        const t = raw.trim();
        if (!t || seen.has(t.toLowerCase())) return;
        seen.add(t.toLowerCase());
        out.push(t);
    };
    for (const t of catalog) push(t);
    for (const p of projects) {
        for (const t of p.tags ?? []) push(t);
    }
    out.sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
    return out;
}