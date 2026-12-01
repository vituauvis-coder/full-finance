/**
 * OAuth Google Calendar — variáveis no `.env` do servidor:
 * - GOOGLE_CALENDAR_CLIENT_ID / GOOGLE_CALENDAR_CLIENT_SECRET (Console → Credentials → OAuth client)
 * - GOOGLE_CALENDAR_REDIRECT_URI (opcional; default callback na porta 3001)
 * - PUBLIC_APP_URL (front; default http://localhost:5174)
 * - GOOGLE_CALENDAR_TIMEZONE (opcional; default America/Sao_Paulo)
 */
const SCOPES = ['https://www.googleapis.com/auth/calendar'];

export function googleCalendarConfig() {
    const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID?.trim() || '';
    const clientSecret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET?.trim() || '';
    const redirectUri =
        process.env.GOOGLE_CALENDAR_REDIRECT_URI?.trim() ||
        'http://localhost:3001/api/integrations/google-calendar/callback';
    const publicAppUrl = (process.env.PUBLIC_APP_URL || 'http://localhost:5174').replace(/\/$/, '');
    return {
        clientId,
        clientSecret,
        redirectUri,
        publicAppUrl,
        scopes: SCOPES,
        configured: Boolean(clientId && clientSecret)
    };
}

export function googleCalendarTimeZone() {
    return process.env.GOOGLE_CALENDAR_TIMEZONE?.trim() || 'America/Sao_Paulo';
}