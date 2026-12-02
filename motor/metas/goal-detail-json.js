export function parseGoalObstacles(raw) {
    if (raw == null || raw === '') return [];
    if (Array.isArray(raw)) return raw.map((x) => String(x).trim()).filter(Boolean);
    if (typeof raw === 'string') {
        try {
            const a = JSON.parse(raw);
            if (!Array.isArray(a)) return [];
            return a.map((x) => (typeof x === 'string' ? x : String(x?.text ?? '').trim())).filter(Boolean);
        } catch {
            return [];
        }
    }
    return [];
}

export function serializeGoalObstacles(items) {
    if (!Array.isArray(items) || !items.length) return '[]';
    const list = items.map((x) => String(x).trim()).filter(Boolean);
    return JSON.stringify(list);
}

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

export function metaTaskProgress(tasks) {
    const list = parseGoalTasks(tasks);
    if (!list.length) return { done: 0, total: 0, percent: null };
    const done = list.filter((t) => t.done).length;
    return {
        done,
        total: list.length,
        percent: Math.round((done / list.length) * 100)
    };
}