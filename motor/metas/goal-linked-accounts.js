import { normalizeMetaGoalIcon } from './goal-icons.js';

export function parseGoalLinkedAccountIds(raw) {
    if (raw == null || raw === '') return [];
    if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
    if (typeof raw === 'string') {
        try {
            const a = JSON.parse(raw);
            return Array.isArray(a) ? a.map(String).filter(Boolean) : [];
        } catch {
            return [];
        }
    }
    return [];
}

export function serializeGoalLinkedAccountIds(ids) {
    if (!ids || !Array.isArray(ids) || ids.length === 0) return null;
    const uniq = [...new Set(ids.map(String).filter(Boolean))];
    return uniq.length ? JSON.stringify(uniq) : null;
}

export function normalizeGoalRow(g) {
    if (!g) return g;
    return {
        ...g,
        linkedAccountIds: parseGoalLinkedAccountIds(g.linkedAccountIds),
        targetDeadline: g.targetDeadline ?? g.target_deadline ?? null,
        goalKind: g.goalKind ?? g.goal_kind ?? 'fazer_algo',
        goalIcon: normalizeMetaGoalIcon(g.goalIcon ?? g.goal_icon),
        description: g.description ?? '',
        quarter: g.quarter ?? ''
    };
}