import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import {
    Dialog,
    DialogBody,
    DialogCloseButton,
    DialogFooter,
    DialogHeader,
    DialogPanel,
    DialogTitle
} from '../../../../components/ui/dialog';
import type { GoogleAgendaKind, GoogleCalendarMeta, GoogleCalendarStatus } from '../../api/googleCalendar';
import { displayGoogleCalendarName } from '../../domain/googleCalendarCategories';
import { sortTarefasCategories } from '../../domain/fixedCategories';
import type { LifeTaskCategory } from '../../types';

type Props = {
    open: boolean;
    onClose: () => void;
    onManageAreas?: () => void;
    status: GoogleCalendarStatus | null;
    calendars: GoogleCalendarMeta[];
    calendarAreaMap: Record<string, string>;
    calendarKindMap: Record<string, GoogleAgendaKind>;
    categories: LifeTaskCategory[];
    busy: boolean;
    error: string | null;
    syncSummary?: string | null;
    onConnect: () => void;
    onDisconnect: () => void;
    onSync: () => void;
    onCalendarAreaChange: (calendarId: string, categoryId: string | null) => void;
    onCalendarKindChange: (calendarId: string, kind: GoogleAgendaKind | 'auto') => void;
    onExportByCategoryChange: (enabled: boolean) => void;
    onEnsureExportCalendars: () => void;
};

export function TarefasAgendaIntegrationsDialog({
    open,
    onClose,
    onManageAreas,
    status,
    calendars,
    calendarAreaMap,
    calendarKindMap,
    categories,
    busy,
    error,
    syncSummary,
    onConnect,
    onDisconnect,
    onSync,
    onCalendarAreaChange,
    onCalendarKindChange,
    onExportByCategoryChange,
    onEnsureExportCalendars
}: Props) {
    const googleConnected = Boolean(status?.connected);
    const googleConfigured = status?.configured !== false;
    const areaOptions = sortTarefasCategories(categories);

    return (
        <Dialog open={open} onClose={onClose} id="tarefas-agenda-integrations-dialog">
            <DialogPanel size="md" className="tarefas-agenda-integrations">
                <DialogHeader>
                    <DialogTitle>Integrações</DialogTitle>
                    <DialogCloseButton />
                </DialogHeader>
                <DialogBody>
                    <ul className="tarefas-agenda-integrations__list">
                        <li className="tarefas-agenda-integrations__item">
                            <span className="tarefas-agenda-integrations__icon" aria-hidden>
                                <MaterialIcon name="calendar_month" variant="app" opticalSize={22} />
                            </span>
                            <span className="tarefas-agenda-integrations__copy">
                                <strong>Calendário do app</strong>
                                <span>Tarefas com data e horário aparecem na agenda.</span>
                            </span>
                            <span className="tarefas-agenda-rail__badge">ativo</span>
                        </li>
                        <li
                            className={`tarefas-agenda-integrations__item${googleConnected ? '' : ' is-soon'}`}
                        >
                            <span className="tarefas-agenda-integrations__icon" aria-hidden>
                                <MaterialIcon name="event" variant="app" opticalSize={22} />
                            </span>
                            <span className="tarefas-agenda-integrations__copy">
                                <strong>Google Calendar</strong>
                                <span>
                                    {googleConnected
                                        ? 'Tarefas com prazo ou início viram eventos no calendário secundário «Meu Mundo» (não no «Pessoal»). Projetos aparecem como «Projeto: …». Marque «Meu Mundo» na lista de calendários do Google.'
                                        : googleConfigured
                                          ? 'Conecte sua conta Google para espelhar tarefas e ver todos os seus eventos aqui.'
                                          : 'Configure GOOGLE_CALENDAR_CLIENT_ID e GOOGLE_CALENDAR_CLIENT_SECRET no servidor.'}
                                </span>
                            </span>
                            <span className="tarefas-agenda-rail__badge">
                                {googleConnected ? 'conectado' : googleConfigured ? 'off' : 'config'}
                            </span>
                        </li>
                    </ul>

                    <div className="tarefas-agenda-integrations__actions">
                        {googleConfigured ? (
                            googleConnected ? (
                                <>
                                    <button
                                        type="button"
                                        className="tarefas-agenda-integrations__btn"
                                        disabled={busy}
                                        onClick={() => void onSync()}
                                    >
                                        <MaterialIcon name="sync" variant="app" opticalSize={18} />
                                        Sincronizar agora
                                    </button>
                                    <button
                                        type="button"
                                        className="tarefas-agenda-integrations__btn tarefas-agenda-integrations__btn--ghost"
                                        disabled={busy}
                                        onClick={() => void onDisconnect()}
                                    >
                                        Desconectar Google
                                    </button>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    className="tarefas-agenda-integrations__btn tarefas-agenda-integrations__btn--primary"
                                    disabled={busy}
                                    onClick={() => void onConnect()}
                                >
                                    <MaterialIcon name="login" variant="app" opticalSize={18} />
                                    Conectar com Google
                                </button>
                            )
                        ) : null}
                    </div>

                    {syncSummary ? (
                        <p className="tarefas-agenda-integrations__sync-ok" role="status">
                            {syncSummary}
                        </p>
                    ) : null}

                    {googleConnected ? (
                        <section className="tarefas-agenda-integrations__map" aria-label="Espelhar no Google">
                            <h3 className="tarefas-agenda-integrations__map-title">Espelhar no Google (Meu Mundo →)</h3>
                            <p className="tarefas-agenda-integrations__map-hint">
                                Cria um calendário no Google para cada área (<em>Meu Mundo · Projetos</em>, etc.) com cor
                                próxima da área. Tarefas com data passam a sair nesses calendários em vez de um único
                                «Meu Mundo».
                            </p>
                            <label className="tarefas-agenda-integrations__toggle">
                                <input
                                    type="checkbox"
                                    checked={Boolean(status?.exportByCategory)}
                                    disabled={busy}
                                    onChange={(e) => void onExportByCategoryChange(e.target.checked)}
                                />
                                Um calendário Google por área
                            </label>
                            {status?.exportByCategory ? (
                                <button
                                    type="button"
                                    className="tarefas-agenda-integrations__btn tarefas-agenda-integrations__btn--ghost"
                                    disabled={busy}
                                    onClick={() => void onEnsureExportCalendars()}
                                >
                                    Atualizar calendários e cores no Google
                                </button>
                            ) : null}
                        </section>
                    ) : null}

                    {googleConnected && calendars.length ? (
                        <section className="tarefas-agenda-integrations__map" aria-label="Importar do Google">
                            <h3 className="tarefas-agenda-integrations__map-title">Importar do Google (→ agenda)</h3>
                            <p className="tarefas-agenda-integrations__map-hint">
                                Área e tipo padrão para cada calendário externo. Você ainda pode mudar área e tipo em
                                cada evento (clique no bloco).
                            </p>
                            <ul className="tarefas-agenda-integrations__map-list">
                                {calendars.map((cal) => {
                                    const value = calendarAreaMap[cal.id] ?? '';
                                    const kindVal = calendarKindMap[cal.id] ?? 'auto';
                                    const label = displayGoogleCalendarName(cal.summary);
                                    return (
                                        <li key={cal.id} className="tarefas-agenda-integrations__map-row">
                                            <span className="tarefas-agenda-integrations__map-cal">
                                                {label}
                                                {cal.primary ? (
                                                    <span className="tarefas-agenda-integrations__map-tag">principal</span>
                                                ) : null}
                                            </span>
                                            <select
                                                className="tarefas-agenda-integrations__map-select"
                                                disabled={busy}
                                                value={value}
                                                aria-label={`Área para ${label}`}
                                                onChange={(e) => {
                                                    const next = e.target.value;
                                                    void onCalendarAreaChange(cal.id, next || null);
                                                }}
                                            >
                                                <option value="">Área automática</option>
                                                {areaOptions.map((c) => (
                                                    <option key={c.id} value={c.id}>
                                                        {c.label}
                                                    </option>
                                                ))}
                                            </select>
                                            <select
                                                className="tarefas-agenda-integrations__map-select"
                                                disabled={busy}
                                                value={kindVal}
                                                aria-label={`Tipo para ${label}`}
                                                onChange={(e) => {
                                                    const v = e.target.value as GoogleAgendaKind | 'auto';
                                                    void onCalendarKindChange(cal.id, v);
                                                }}
                                            >
                                                <option value="auto">Tipo automático</option>
                                                <option value="google_event">Evento</option>
                                                <option value="google_task">Tarefa</option>
                                                <option value="meeting_lock">Reunião (ocupação)</option>
                                            </select>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    ) : null}

                    {error ? (
                        <p className="tarefas-agenda-integrations__error" role="alert">
                            {error}
                        </p>
                    ) : null}

                    {onManageAreas ? (
                        <button type="button" className="tarefas-agenda-integrations__areas" onClick={onManageAreas}>
                            <MaterialIcon name="tune" variant="app" opticalSize={18} />
                            Gerenciar áreas da vida
                        </button>
                    ) : null}
                </DialogBody>
                <DialogFooter />
            </DialogPanel>
        </Dialog>
    );
}