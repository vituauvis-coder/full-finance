export const META_QUADRANTS = {
    urgent_important: {
        label: 'Urgente e importante',
        icon: 'local_fire_department',
        tone: 'fire'
    },
    important: {
        label: 'Importante',
        icon: 'star',
        tone: 'star'
    },
    urgent: {
        label: 'Urgente',
        icon: 'bolt',
        tone: 'bolt'
    },
    later: {
        label: 'Depois',
        icon: 'bedtime',
        tone: 'moon'
    }
};

export const META_QUADRANT_KEYS = Object.keys(META_QUADRANTS);

export function normalizeMetaQuadrant(raw) {
    const k = String(raw ?? 'important').trim();
    return META_QUADRANT_KEYS.includes(k) ? k : 'important';
}

export function metaQuadrantMeta(raw) {
    return META_QUADRANTS[normalizeMetaQuadrant(raw)];
}