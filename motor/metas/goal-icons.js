/** Ícones Material da meta (grade no modal «Nova meta»). */
export const META_GOAL_ICON_DEFAULT = 'track_changes';

export const META_GOAL_ICONS = [
    'track_changes',
    'star',
    'menu_book',
    'directions_run',
    'payments',
    'work',
    'favorite',
    'school',
    'home',
    'eco',
    'local_fire_department',
    'emoji_events',
    'flag',
    'lightbulb',
    'trending_up',
    'fitness_center',
    'flight',
    'satellite_alt',
    'music_note',
    'auto_awesome'
];

export function normalizeMetaGoalIcon(raw) {
    const k = String(raw ?? META_GOAL_ICON_DEFAULT).trim();
    return META_GOAL_ICONS.includes(k) ? k : META_GOAL_ICON_DEFAULT;
}