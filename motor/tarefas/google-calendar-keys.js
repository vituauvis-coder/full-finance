/** Metadados em `extendedProperties.private` dos eventos Google. */
export const GOOGLE_CAL_PRIVATE_SOURCE = 'meuMundoSource';
export const GOOGLE_CAL_PRIVATE_SOURCE_ID = 'meuMundoSourceId';
export const GOOGLE_CAL_APP_CALENDAR_SUMMARY = 'Meu Mundo';
export const GOOGLE_CAL_AREA_CALENDAR_PREFIX = 'Meu Mundo · ';

export const GoogleCalendarSourceType = {
    LIFE_TASK: 'life_task',
    TRIP_CHECK: 'trip_check',
    LIFE_PROJECT: 'life_project'
};

export function parseGoogleCalendarSourceId(sourceType, sourceId) {
    return `${sourceType}:${sourceId}`;
}

export function splitGoogleCalendarSourceId(combined) {
    if (!combined || typeof combined !== 'string') return null;
    const i = combined.indexOf(':');
    if (i < 1) return null;
    return { sourceType: combined.slice(0, i), sourceId: combined.slice(i + 1) };
}