import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useFinanceData } from '../../../app/FinanceDataProvider';
import { TarefasPageSkeleton } from '../../../components/skeleton/TarefasPageSkeleton';
import { useFinanceShellVeil } from '../../../hooks/useFinanceShellVeil';
import type { LifeProject, LifeTask } from '../types';
import { useLifeTaskCategories } from '../hooks/useLifeTaskCategories';
import { agendaProjectSpans, projetosEmAndamento } from '../domain/agendaProjects';
import { mergeAgendaLifeTasks } from '../domain/tarefasCategoryTasks';
import {
    isGoogleAgendaTask,
    isGoogleCalendarTaskId,
    isGoogleMeetingLockTask,
    isGoogleReadOnlyEvent,
    mergeGoogleIntoAgendaTasks,
    parseGoogleCalendarTaskId
} from '../domain/googleCalendarAgenda';
import { updateLifeTask } from '../api/tasks';
import { promoteGoogleAgendaTask } from '../domain/promoteGoogleAgendaTask';
import { normalizeLifeTask } from '../domain/tarefasHome';
import { isTripChecklistTaskId } from '../domain/tripChecklistTasks';
import { findLifeTaskById } from '../domain/tarefasTaskSort';
import { useTripChecklistTasks } from '../hooks/useTripChecklistTasks';
import { rescheduleAgendaTask } from '../domain/rescheduleAgendaTask';
import { toggleTaskDone } from '../domain/toggleTaskDone';
import {
    AGENDA_HOUR_END,
    AGENDA_HOUR_START,
    AGENDA_SLOT_PX,
    endMinutesDefault,
    formatMinutesAsTime,
    startOfWeekMonday,
    tasksForMonth,
    tasksForWeek,
    toDateKey,
    tasksSchedulable,
    tasksWithoutDate,
    todayAgendaTasks,
    weekDayKeys,
    type AgendaRescheduleAnchor
} from '../domain/tarefasAgenda';
import { useAgendaBlockDrag } from '../hooks/useAgendaBlockDrag';
import { useTarefasModals } from '../hooks/useTarefasModals';
import { TarefasPageShell } from '../components/TarefasPageShell';
import { TaskDetailModal } from '../components/TaskDetailModal';
import { TarefasCategoriesModal } from '../components/TarefasCategoriesModal';
import { TarefasAgendaRail } from '../components/agenda/TarefasAgendaRail';
import { TarefasAgendaWeekGrid } from '../components/agenda/TarefasAgendaWeekGrid';
import { TarefasAgendaPlannerView } from '../components/agenda/TarefasAgendaPlannerView';
import {
    TarefasAgendaToolbar,
    anchorsFromDayKey,
    syncAnchorsFromToday,
    type AgendaViewMode
} from '../components/agenda/TarefasAgendaToolbar';
import { TarefasAgendaIntegrationsDialog } from '../components/agenda/TarefasAgendaIntegrationsDialog';
import { useGoogleCalendarContext } from '../context/GoogleCalendarProvider';
import {
    TarefasAgendaScheduleDialog,
    type AgendaScheduleAnchor
} from '../components/agenda/TarefasAgendaScheduleDialog';
import { TarefasAgendaTaskPeek } from '../components/agenda/TarefasAgendaTaskPeek';
import { TarefasAgendaProjectPeek } from '../components/agenda/TarefasAgendaProjectPeek';
import '../styles/tarefas.css';

function filterSlotsByCategories<T extends { task: LifeTask }>(
    rows: T[],
    hiddenCategoryIds: Set<string>
): T[] {
    if (!hiddenCategoryIds.size) return rows;
    return rows.filter((s) => !s.task.categoryId || !hiddenCategoryIds.has(s.task.categoryId));
}

export function TarefasAgendaPage() {
    const navigate = useNavigate();
    const { data, error, refresh } = useFinanceData();
    const showSkeleton = useFinanceShellVeil('tarefas');
    const modals = useTarefasModals();
    const [areasOpen, setAreasOpen] = useState(false);
    const [view, setView] = useState<AgendaViewMode>('planner');
    const [, startViewTransition] = useTransition();
    const onAgendaViewChange = useCallback(
        (next: AgendaViewMode) => {
            startViewTransition(() => setView(next));
        },
        [startViewTransition]
    );
    const [weekStart, setWeekStart] = useState(() => startOfWeekMonday(new Date()));
    const [dayFocus, setDayFocus] = useState(() => new Date());
    const [monthAnchor, setMonthAnchor] = useState(() => new Date());
    const [hiddenCategoryIds, setHiddenCategoryIds] = useState<Set<string>>(() => new Set());
    const [peekId, setPeekId] = useState<string | null>(null);
    const [peekProject, setPeekProject] = useState<LifeProject | null>(null);
    const [scheduleAnchor, setScheduleAnchor] = useState<AgendaScheduleAnchor | null>(null);
    const [scheduleBusy, setScheduleBusy] = useState(false);
    const [toggleBusyId, setToggleBusyId] = useState<string | null>(null);
    const [integrationsOpen, setIntegrationsOpen] = useState(false);
    const [searchParams, setSearchParams] = useSearchParams();
    const googleCal = useGoogleCalendarContext();

    const categories = useLifeTaskCategories();
    const tasksRaw = useMemo(() => (data?.userLifeTasks ?? []) as LifeTask[], [data?.userLifeTasks]);
    const lifeTasks = useMemo(() => tasksRaw.map(normalizeLifeTask), [tasksRaw]);
    const { trips, tripChecklistTasks, reloadTripChecklists } = useTripChecklistTasks(categories);
    const tasksBase = useMemo(
        () => mergeAgendaLifeTasks(lifeTasks, tripChecklistTasks),
        [lifeTasks, tripChecklistTasks]
    );
    const tasks = useMemo(
        () =>
            mergeGoogleIntoAgendaTasks(
                tasksBase,
                googleCal.events,
                categories,
                googleCal.calendarAreaMap,
                googleCal.eventCategoryOverrides,
                googleCal.eventKindOverrides,
                googleCal.calendarKindMap,
                googleCal.eventPriorityOverrides
            ),
        [
            tasksBase,
            googleCal.events,
            googleCal.calendarAreaMap,
            googleCal.eventCategoryOverrides,
            googleCal.eventKindOverrides,
            googleCal.calendarKindMap,
            googleCal.eventPriorityOverrides,
            categories
        ]
    );
    const schedulable = useMemo(() => tasksSchedulable(lifeTasks), [lifeTasks]);

    const ongoingProjects = useMemo(
        () => projetosEmAndamento((data?.userLifeProjects ?? []) as LifeProject[]),
        [data?.userLifeProjects]
    );

    const railSlots = useMemo(() => {
        return filterSlotsByCategories(tasksForWeek(tasks, weekStart), hiddenCategoryIds);
    }, [tasks, weekStart, hiddenCategoryIds]);

    const plannerDaySlots = useMemo(() => {
        const dayKey = toDateKey(dayFocus);
        const seen = new Set<string>();
        return filterSlotsByCategories(tasksForWeek(tasks, startOfWeekMonday(dayFocus)), hiddenCategoryIds)
            .filter((s) => {
                if (s.dayKey !== dayKey) return false;
                const key = `${s.task.id}:${s.dayKey}`;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            });
    }, [tasks, dayFocus, hiddenCategoryIds]);

    const gridSlots = useMemo(
        () => filterSlotsByCategories(tasksForWeek(tasks, weekStart), hiddenCategoryIds),
        [tasks, weekStart, hiddenCategoryIds]
    );

    const monthSlots = useMemo(
        () => filterSlotsByCategories(tasksForMonth(tasks, monthAnchor), hiddenCategoryIds),
        [tasks, monthAnchor, hiddenCategoryIds]
    );

    const todayTasks = useMemo(
        () =>
            todayAgendaTasks(tasks).filter(
                (t) => !isGoogleMeetingLockTask(t) && !isGoogleReadOnlyEvent(t)
            ),
        [tasks]
    );
    const backlog = useMemo(() => tasksWithoutDate(tasks), [tasks]);
    const editing = useMemo(() => {
        if (!modals.editingId) return null;
        return findLifeTaskById(modals.editingId, lifeTasks, tripChecklistTasks, tasksRaw);
    }, [modals.editingId, lifeTasks, tripChecklistTasks, tasksRaw]);

    const peekTask = peekId ? tasks.find((t) => t.id === peekId) ?? null : null;
    const canvasHeight = (AGENDA_HOUR_END - AGENDA_HOUR_START) * AGENDA_SLOT_PX;

    const onRefresh = useCallback(async () => {
        await refresh();
        await reloadTripChecklists();
        await googleCal.refreshConnectedAgenda({ connected: true });
    }, [refresh, reloadTripChecklists, googleCal]);

    useEffect(() => {
        const flag = searchParams.get('googleCalendar');
        if (!flag) return;
        const next = new URLSearchParams(searchParams);
        next.delete('googleCalendar');
        next.delete('message');
        setSearchParams(next, { replace: true });
        if (flag === 'connected') {
            void googleCal.refreshStatus().then((s) => {
                if (s?.connected) void googleCal.refreshConnectedAgenda({ connected: true });
            });
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync once after OAuth redirect
    }, [searchParams]);

    const openAreas = useCallback(() => {
        setAreasOpen(true);
        setIntegrationsOpen(false);
        void refresh();
    }, [refresh]);

    const onViewTask = useCallback((id: string) => {
        setPeekProject(null);
        setPeekId(id);
    }, []);

    const onPeekCategoryChange = useCallback(
        async (task: LifeTask, categoryId: string) => {
            if (isGoogleCalendarTaskId(task.id)) {
                const parsed = parseGoogleCalendarTaskId(task.id);
                if (!parsed) return;
                await googleCal.setEventAgendaPrefs(parsed.calendarId, parsed.googleEventId, {
                    categoryId
                });
                return;
            }
            if (task.projectId || isTripChecklistTaskId(task.id)) return;
            await updateLifeTask(task.id, { categoryId });
            await onRefresh();
        },
        [googleCal, onRefresh]
    );

    const onPeekPriorityChange = useCallback(
        async (task: LifeTask, priority: string) => {
            if (isGoogleCalendarTaskId(task.id)) {
                const parsed = parseGoogleCalendarTaskId(task.id);
                if (!parsed) return;
                await googleCal.setEventAgendaPrefs(parsed.calendarId, parsed.googleEventId, { priority });
                return;
            }
            if (task.projectId || isTripChecklistTaskId(task.id)) return;
            await updateLifeTask(task.id, { priority });
            await onRefresh();
        },
        [googleCal, onRefresh]
    );

    const onPeekKindChange = useCallback(
        async (task: LifeTask, kind: import('../api/googleCalendar').GoogleAgendaKind) => {
            const parsed = parseGoogleCalendarTaskId(task.id);
            if (!parsed) return;
            await googleCal.setEventKind(parsed.calendarId, parsed.googleEventId, kind);
        },
        [googleCal]
    );

    const onViewProject = useCallback((project: LifeProject) => {
        setPeekId(null);
        setPeekProject(project);
    }, []);

    const openProjectPanel = useCallback(
        (projectId: string) => {
            setPeekProject(null);
            navigate(`/tarefas/projetos?p=${encodeURIComponent(projectId)}`);
        },
        [navigate]
    );

    const persistTaskSchedule = useCallback(
        async (taskId: string, anchor: AgendaRescheduleAnchor) => {
            const raw =
                tasksRaw.find((x) => x.id === taskId) ?? tasks.find((t) => t.id === taskId) ?? null;
            if (isGoogleCalendarTaskId(taskId)) return;
            if (!raw && !isTripChecklistTaskId(taskId)) return;
            await rescheduleAgendaTask(taskId, anchor, raw);
            await onRefresh();
        },
        [tasksRaw, tasks, onRefresh]
    );

    const drag = useAgendaBlockDrag({
        canvasHeight,
        onViewTask,
        onReschedule: (taskId, anchor) => void persistTaskSchedule(taskId, anchor)
    });

    const projectSpans = useMemo(() => {
        const allProjects = ((data?.userLifeProjects ?? []) as LifeProject[]).filter((p) => !p.archived);
        const keys = view === 'planner' ? [toDateKey(dayFocus)] : weekDayKeys(weekStart);
        return agendaProjectSpans(allProjects, keys);
    }, [data?.userLifeProjects, view, dayFocus, weekStart]);

    const onToggleDone = useCallback(
        async (task: LifeTask) => {
            if (isGoogleCalendarTaskId(task.id) && !isGoogleAgendaTask(task)) return;
            setToggleBusyId(task.id);
            try {
                if (isGoogleAgendaTask(task)) {
                    const done = normalizeLifeTask(task).status === 'feita';
                    await promoteGoogleAgendaTask(task, !done);
                } else {
                    await toggleTaskDone(task);
                }
                await onRefresh();
            } finally {
                setToggleBusyId(null);
            }
        },
        [onRefresh]
    );

    const onScheduleSlot = useCallback((dayKey: string, startMin: number, allDay: boolean) => {
        setScheduleAnchor({
            dayKey,
            startMin,
            endMin: allDay ? startMin + 60 : endMinutesDefault(startMin),
            allDay
        });
    }, []);

    const onPickDate = useCallback((dayKey: string) => {
        const a = anchorsFromDayKey(dayKey);
        setWeekStart(a.weekStart);
        setDayFocus(a.dayFocus);
        setMonthAnchor(a.monthAnchor);
        setView('planner');
    }, []);

    const onToggleCategory = useCallback((id: string) => {
        setHiddenCategoryIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }, []);

    const closeSchedule = useCallback(() => {
        setScheduleAnchor(null);
    }, []);

    const placeTaskAtAnchor = useCallback(
        async (taskId: string) => {
            if (!scheduleAnchor) return;
            setScheduleBusy(true);
            try {
                await persistTaskSchedule(taskId, scheduleAnchor);
                closeSchedule();
            } finally {
                setScheduleBusy(false);
            }
        },
        [scheduleAnchor, persistTaskSchedule, closeSchedule]
    );

    const createAtAnchor = useCallback(() => {
        if (!scheduleAnchor) return;
        closeSchedule();
        modals.openCreateAt({
            dueDate: scheduleAnchor.dayKey,
            dueTimeStart: scheduleAnchor.allDay ? undefined : formatMinutesAsTime(scheduleAnchor.startMin),
            dueTimeEnd: scheduleAnchor.allDay ? undefined : formatMinutesAsTime(scheduleAnchor.endMin)
        });
    }, [scheduleAnchor, closeSchedule, modals]);

    const openEditFromPeek = useCallback(() => {
        if (!peekId) return;
        if (isGoogleCalendarTaskId(peekId)) return;
        const id = peekId;
        setPeekId(null);
        modals.openEdit(id);
    }, [peekId, modals]);

    const onToday = useCallback(() => {
        const a = syncAnchorsFromToday();
        setWeekStart(a.weekStart);
        setDayFocus(a.dayFocus);
        setMonthAnchor(a.monthAnchor);
    }, []);

    if (showSkeleton) {
        return (
            <TarefasPageShell className="tarefas-page--agenda">
                <TarefasPageSkeleton />
            </TarefasPageShell>
        );
    }

    if (error || !data) {
        return (
            <TarefasPageShell className="tarefas-page--agenda">
                <p role="alert">{error ?? 'Sem dados'}</p>
            </TarefasPageShell>
        );
    }

    return (
        <TarefasPageShell className="tarefas-page--agenda">
            <div className="tarefas-page__inner tarefas-agenda">
                <TarefasAgendaToolbar
                    view={view}
                    onViewChange={onAgendaViewChange}
                    weekStart={weekStart}
                    dayFocus={dayFocus}
                    monthAnchor={monthAnchor}
                    onWeekStartChange={setWeekStart}
                    onDayFocusChange={setDayFocus}
                    onMonthAnchorChange={setMonthAnchor}
                    onToday={onToday}
                    onOpenIntegrations={() => setIntegrationsOpen(true)}
                />
                <div
                    className={`tarefas-agenda__body${view === 'planner' ? ' tarefas-agenda__body--planner' : ' tarefas-agenda__body--week'}`}
                >
                    {view === 'week' ? (
                    <TarefasAgendaRail
                        weekStart={weekStart}
                        monthAnchor={weekStart}
                        slots={railSlots}
                        categories={categories}
                        hiddenCategoryIds={hiddenCategoryIds}
                        todayTasks={todayTasks}
                        ongoingProjects={ongoingProjects}
                        backlog={backlog}
                        onToggleCategory={onToggleCategory}
                        onPickDate={onPickDate}
                        onOpenTask={onViewTask}
                        onToggleDone={onToggleDone}
                        toggleBusyId={toggleBusyId}
                        onBacklogPointerDown={drag.onBacklogPointerDown}
                        draggingTaskId={drag.draggingId}
                        shouldBlockTaskOpen={drag.shouldBlockSlotClick}
                    />
                    ) : null}
                    <section
                        className={`tarefas-agenda__main${
                            view === 'planner' ? ' tarefas-agenda__main--planner' : ' tarefas-agenda__main--week'
                        }`}
                    >
                        <div
                            className="tarefas-agenda__view-pane"
                            hidden={view !== 'planner'}
                            aria-hidden={view !== 'planner'}
                        >
                            <TarefasAgendaPlannerView
                                monthAnchor={monthAnchor}
                                dayFocus={dayFocus}
                                tasks={tasks}
                                monthSlots={monthSlots}
                                daySlots={plannerDaySlots}
                                projectSpans={projectSpans}
                                categories={categories}
                                drag={drag}
                                onPickDay={onPickDate}
                                onViewTask={onViewTask}
                                onViewProject={onViewProject}
                                onToggleDone={onToggleDone}
                                toggleBusyId={toggleBusyId}
                                onScheduleSlot={onScheduleSlot}
                            />
                        </div>
                        <div
                            className="tarefas-agenda__view-pane"
                            hidden={view !== 'week'}
                            aria-hidden={view !== 'week'}
                        >
                            <TarefasAgendaWeekGrid
                                weekStart={weekStart}
                                slots={gridSlots}
                                drag={drag}
                                projectSpans={projectSpans}
                                categories={categories}
                                onViewTask={onViewTask}
                                onViewProject={onViewProject}
                                onScheduleSlot={onScheduleSlot}
                                onToggleDone={onToggleDone}
                                toggleBusyId={toggleBusyId}
                            />
                        </div>
                    </section>
                </div>
            </div>
            <TarefasAgendaTaskPeek
                open={Boolean(peekTask)}
                task={peekTask}
                categories={categories}
                categoryBusy={googleCal.busy || toggleBusyId != null}
                onClose={() => setPeekId(null)}
                onEdit={openEditFromPeek}
                onCategoryChange={(task, categoryId) => void onPeekCategoryChange(task, categoryId)}
                onPriorityChange={(task, priority) => void onPeekPriorityChange(task, priority)}
                onAgendaKindChange={(task, kind) => void onPeekKindChange(task, kind)}
                saveError={googleCal.error}
            />
            <TarefasAgendaProjectPeek
                open={Boolean(peekProject)}
                project={peekProject}
                categories={categories}
                onClose={() => setPeekProject(null)}
                onOpenFull={openProjectPanel}
            />
            <TarefasAgendaScheduleDialog
                open={Boolean(scheduleAnchor)}
                anchor={scheduleAnchor}
                tasks={schedulable}
                categories={categories}
                busy={scheduleBusy}
                onClose={closeSchedule}
                onPlaceTask={(id) => void placeTaskAtAnchor(id)}
                onCreateNew={createAtAnchor}
            />
            <TarefasAgendaIntegrationsDialog
                open={integrationsOpen}
                onClose={() => setIntegrationsOpen(false)}
                onManageAreas={openAreas}
                status={googleCal.status}
                calendars={googleCal.calendars}
                calendarAreaMap={googleCal.calendarAreaMap}
                calendarKindMap={googleCal.calendarKindMap}
                categories={categories}
                busy={googleCal.busy}
                error={googleCal.error}
                syncSummary={googleCal.syncSummary}
                onConnect={googleCal.connect}
                onDisconnect={googleCal.disconnect}
                onSync={googleCal.syncNow}
                onCalendarAreaChange={googleCal.setCalendarArea}
                onCalendarKindChange={googleCal.setCalendarKind}
                onExportByCategoryChange={googleCal.setExportByCategory}
                onEnsureExportCalendars={googleCal.ensureExportCalendars}
            />
            <TaskDetailModal
                open={modals.createOpen}
                task={editing}
                categories={categories}
                trips={trips}
                createDefaults={modals.createDefaults}
                onClose={modals.closeModal}
                onSaved={onRefresh}
            />
            <TarefasCategoriesModal
                open={areasOpen}
                categories={categories}
                onClose={() => setAreasOpen(false)}
                onSaved={onRefresh}
            />
        </TarefasPageShell>
    );
}