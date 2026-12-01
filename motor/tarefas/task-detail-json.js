export function parseGoalTasks(raw) {
    if (raw == null || raw === '') return [];
    if (Array.isArray(raw)) {
        return raw
            .map((t, i) => ({
                id: String(t?.id ?? `task-${i}`),
                title: String(t?.title ?? '').trim(),
                done: Boolean(t?.done)
            }))
            .filter((t) => t.title);
    }
    if (typeof raw === 'string') {
        try {
            const a = JSON.parse(raw);
            return parseGoalTasks(a);
        } catch {
            return [];
        }
    }
    return [];
}

export function serializeGoalTasks(tasks) {
    if (!Array.isArray(tasks) || !tasks.length) return '[]';
    const list = tasks
        .map((t) => ({
            id: String(t.id || `task-${Math.random().toString(36).slice(2, 9)}`),
            title: String(t.title ?? '').trim(),
            done: Boolean(t.done)
        }))
        .filter((t) => t.title);
    return JSON.stringify(list);
}