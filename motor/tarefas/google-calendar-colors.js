/** Paleta de cores de calendário secundário (Google Calendar API). */
export const GOOGLE_CALENDAR_BACKGROUND_COLORS = [
    '#ac7257',
    '#d06b64',
    '#f83a22',
    '#fa573c',
    '#ff7537',
    '#ffad46',
    '#42d692',
    '#16a765',
    '#7bd148',
    '#b3dc6c',
    '#fbe983',
    '#fad165',
    '#92e1c0',
    '#9fe1e7',
    '#9fc6e7',
    '#4986e7',
    '#9a9cff',
    '#b99aff',
    '#c2c2c2',
    '#cabdbf',
    '#cca6ac',
    '#f691b2',
    '#cd74e6',
    '#a47ae2'
];

function hexToRgb(hex) {
    const h = String(hex ?? '')
        .trim()
        .replace(/^#/, '');
    if (h.length !== 6) return null;
    const n = Number.parseInt(h, 16);
    if (Number.isNaN(n)) return null;
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function hexToGoogleCalendarColor(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return GOOGLE_CALENDAR_BACKGROUND_COLORS[15];
    let best = GOOGLE_CALENDAR_BACKGROUND_COLORS[0];
    let bestDist = Infinity;
    for (const candidate of GOOGLE_CALENDAR_BACKGROUND_COLORS) {
        const c = hexToRgb(candidate);
        if (!c) continue;
        const dist = (rgb.r - c.r) ** 2 + (rgb.g - c.g) ** 2 + (rgb.b - c.b) ** 2;
        if (dist < bestDist) {
            bestDist = dist;
            best = candidate;
        }
    }
    return best;
}