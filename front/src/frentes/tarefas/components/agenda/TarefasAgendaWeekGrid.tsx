import { useEffect, useState } from 'react';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { projetosCategoryColor, taskCategoryColor } from '../../domain/tarefasHome';
import { displayGoogleAgendaTitle, GOOGLE_AGENDA_KIND } from '@motor/tarefas/google-agenda-classify.js';
import {
    isGoogleAgendaTask,
    isGoogleCalendarTaskId,
    isGoogleMeetingLockTask,
    showCalendarSourceIcon
} from '../../domain/googleCalendarAgenda';
import { normalizeTaskStatus } from '../../domain/taskStatuses';
import { formatTaskPeriodOnCard } from '../../domain/taskScheduleDates';
import type { LifeTask } from '../../types';
import {
    AGENDA_HOUR_END,
    AGENDA_HOUR_START,
    AGENDA_SLOT_PX,
    type AgendaTaskSlot,
    heightForSlot,
    parseLocalDate,
    nowLineTopPx,
    snapMinutesFromCanvasClick,
    topForMinutes,
    toDateKey,
    weekDayKeys
} from '../../domain/tarefasAgenda';
import type { AgendaProjectSpan } from '../../domain/agendaProjects';
import type { LifeProject } from '../../types';
import { formatAgendaProjectPeriod, projectBarInWeek } from '../../domain/agendaProjects';
import type { useAgendaBlockDrag } from '../../hooks/useAgendaBlockDrag';
import type { LifeTaskCategory } from '../../types';

type AgendaDragApi = ReturnType<typeof useAgendaBlockDrag>;

const WEEKDAY = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const DAY_NUM = new Intl.DateTimeFormat('pt-BR', { day: 'numeric' });

type Props = {
    weekStart: Date;
    dayKeys?: string[];
    layout?: 'week' | 'day';
    slots: AgendaTaskSlot[];
    categories: LifeTaskCategory[];
    drag: AgendaDragApi;
    projectSpans?: AgendaProjectSpan[];
    onViewTask: (id: string) => void;
    onViewProject: (project: LifeProject) => void;
    onScheduleSlot: (dayKey: string, startMin: number, allDay: boolean) => void;
    onToggleDone: (task: LifeTask) => void;
    toggleBusyId: string | null;
};

export function TarefasAgendaWeekGrid({
    weekStart,
    dayKeys: dayKeysProp,
    layout = 'week',
    slots,
    categories,
    drag,
    projectSpans = [],
    onViewTask,
    onViewProject,
    onScheduleSlot,
    onToggleDone,
    toggleBusyId
}: Props) {
    const [now, setNow] = useState(() => new Date());
    const todayKey = toDateKey(now);
    const dayKeys = dayKeysProp ?? weekDayKeys(weekStart);
    const weekHasToday = dayKeys.includes(todayKey);
    const nowTop = weekHasToday ? nowLineTopPx(now) : null;
    const hours = Array.from({ length: AGENDA_HOUR_END - AGENDA_HOUR_START + 1 }, (_, i) => AGENDA_HOUR_START + i);
    const canvasHeight = (AGENDA_HOUR_END - AGENDA_HOUR_START) * AGENDA_SLOT_PX;

    useEffect(() => {
        const tick = () => setNow(new Date());
        const id = window.setInterval(tick, 60_000);
        return () => window.clearInterval(id);
    }, []);

    const byDay = new Map<string, AgendaTaskSlot[]>();
    for (const key of dayKeys) byDay.set(key, []);
    for (const slot of slots) {
        byDay.get(slot.dayKey)?.push(slot);
    }

    const colCount = dayKeys.length;
    const projectBars = projectSpans
        .map((span) => ({ span, clip: projectBarInWeek(span, dayKeys) }))
        .filter((row): row is { span: AgendaProjectSpan; clip: { startIdx: number; endIdx: number } } => row.clip != null);
    const showProjLane = projectBars.length > 0;
    const laneRowHeight = 3.05;
    const laneHeightRem = showProjLane ? projectBars.length * laneRowHeight + 0.35 : 0;

    return (
        <>
            {drag.DragGhost}
            <div
                className={`tarefas-agenda-grid${layout === 'day' ? ' tarefas-agenda-grid--day' : ''}${
                    showProjLane ? ' tarefas-agenda-grid--projects' : ''
                }`}
                role="grid"
                aria-label={layout === 'day' ? 'Dia' : 'Semana'}
                style={
                    showProjLane
                        ? ({ '--proj-lane-height': `${laneHeightRem}rem` } as React.CSSProperties)
                        : undefined
                }
            >
                <div className="tarefas-agenda-grid__corner" aria-hidden />
                {dayKeys.map((key) => {
                    const d = parseLocalDate(key);
                    const isToday = key === todayKey;
                    return (
                        <header key={key} className={`tarefas-agenda-grid__day-head${isToday ? ' is-today' : ''}`}>
                            <span className="tarefas-agenda-grid__dow">
                                {WEEKDAY.format(d)}
                                {isToday ? (
                                    <span className="tarefas-agenda-grid__dow-today">Hoje</span>
                                ) : null}
                            </span>
                            <span className="tarefas-agenda-grid__dom">{DAY_NUM.format(d)}</span>
                        </header>
                    );
                })}

                {showProjLane ? (
                    <>
                        <div className="tarefas-agenda-grid__proj-gutter" aria-hidden />
                        <div
                            className="tarefas-agenda-grid__proj-lane"
                            aria-label="Projetos no período"
                            style={{ height: `${laneHeightRem}rem` }}
                        >
                            {projectBars.map(({ span, clip }, row) => {
                                const accent = projetosCategoryColor(categories);
                                const leftPct = (clip.startIdx / colCount) * 100;
                                const widthPct = ((clip.endIdx - clip.startIdx + 1) / colCount) * 100;
                                const visStartKey = dayKeys[clip.startIdx];
                                const visEndKey = dayKeys[clip.endIdx];
                                const roundStart = visStartKey === span.startKey;
                                const roundEnd = visEndKey === span.endKey;
                                const shape =
                                    roundStart && roundEnd
                                        ? 'single'
                                        : roundStart
                                          ? 'start'
                                          : roundEnd
                                            ? 'end'
                                            : 'middle';
                                const showBarDetails =
                                    shape === 'single' ||
                                    shape === 'start' ||
                                    shape === 'end' ||
                                    clip.startIdx === 0;
                                return (
                                    <button
                                        key={span.project.id}
                                        type="button"
                                        className={`tarefas-agenda-project-bar tarefas-agenda-project-bar--${shape}`}
                                        style={
                                            {
                                                '--proj-accent': accent,
                                                '--proj-lane-row': `${laneRowHeight}rem`,
                                                left: `calc(${leftPct}% + 0.12rem)`,
                                                width: `calc(${widthPct}% - 0.24rem)`,
                                                top: `${row * laneRowHeight + 0.14}rem`
                                            } as React.CSSProperties
                                        }
                                        title={`${span.project.title} · ${span.startKey} → ${span.endKey}`}
                                        onPointerDown={(e) => e.stopPropagation()}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onViewProject(span.project);
                                        }}
                                    >
                                        {showBarDetails ? (
                                            <span className="tarefas-agenda-project-bar__inner">
                                                <span className="tarefas-agenda-project-bar__title">{span.project.title}</span>
                                                <span className="tarefas-agenda-project-bar__meta">
                                                    <span className="tarefas-agenda-project-bar__tag">Projeto</span>
                                                    <span className="tarefas-agenda-project-bar__period">
                                                        {formatAgendaProjectPeriod(span.startKey, span.endKey)}
                                                    </span>
                                                </span>
                                            </span>
                                        ) : (
                                            <span
                                                className="tarefas-agenda-project-bar__cont"
                                                aria-label={span.project.title}
                                            />
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </>
                ) : null}

                <div className="tarefas-agenda-grid__times" aria-hidden>
                    {hours.map((h) => (
                        <div key={h} className="tarefas-agenda-grid__time" style={{ height: AGENDA_SLOT_PX }}>
                            {h}:00
                        </div>
                    ))}
                    {nowTop != null ? (
                        <div className="tarefas-agenda-grid__now-gutter" style={{ top: nowTop }} aria-hidden />
                    ) : null}
                </div>

                {dayKeys.map((key, dayIndex) => {
                    const daySlots = byDay.get(key) ?? [];
                    const timed = daySlots.filter((s) => !s.allDay);
                    const allDay = daySlots.filter((s) => s.allDay);
                    const showPreview =
                        drag.preview && !drag.preview.allDay && drag.preview.dayKey === key && drag.preview;

                    return (
                        <div
                            key={key}
                            className={`tarefas-agenda-grid__col${dayIndex % 2 === 1 ? ' is-alt' : ''}${
                                drag.preview?.dayKey === key ? ' is-drop-target' : ''
                            }`}
                            data-day-key={key}
                            role="gridcell"
                        >
                            <div
                                className="tarefas-agenda-grid__allday"
                                title="Clique para agendar o dia inteiro"
                                onClick={(e) => {
                                    if (drag.draggingId || drag.shouldBlockSlotClick()) return;
                                    if ((e.target as HTMLElement).closest('.tarefas-agenda-block, .tarefas-agenda-block__check')) return;
                                    onScheduleSlot(key, AGENDA_HOUR_START * 60, true);
                                }}
                            >
                                {allDay.map((s) => (
                                    <AgendaBlock
                                        key={s.task.id}
                                        slot={s}
                                        categories={categories}
                                        compact
                                        draggingId={drag.draggingId}
                                        onPointerDown={drag.onBlockPointerDown}
                                        onToggleDone={onToggleDone}
                                        toggleBusy={toggleBusyId === s.task.id}
                                        onViewTask={onViewTask}
                                    />
                                ))}
                            </div>
                            <div
                                className="tarefas-agenda-grid__canvas"
                                style={{ height: canvasHeight }}
                                title="Clique para agendar · arraste blocos para mover"
                                onClick={(e) => {
                                    if (drag.draggingId || drag.shouldBlockSlotClick()) return;
                                    if ((e.target as HTMLElement).closest('.tarefas-agenda-block, .tarefas-agenda-block__check')) return;
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    const y = e.clientY - rect.top;
                                    const startMin = snapMinutesFromCanvasClick(y, canvasHeight);
                                    onScheduleSlot(key, startMin, false);
                                }}
                            >
                                {key === todayKey && nowTop != null ? (
                                    <div className="tarefas-agenda-grid__now-line" style={{ top: nowTop }} aria-hidden />
                                ) : null}
                                {showPreview ? (
                                    <div
                                        className="tarefas-agenda-grid__drop-preview"
                                        style={{
                                            top: topForMinutes(drag.preview!.startMin),
                                            height: heightForSlot(drag.preview!.startMin, drag.preview!.endMin)
                                        }}
                                        aria-hidden
                                    />
                                ) : null}
                                {hours.map((h) => (
                                    <div
                                        key={h}
                                        className="tarefas-agenda-grid__hour-line"
                                        style={{ top: (h - AGENDA_HOUR_START) * AGENDA_SLOT_PX }}
                                    />
                                ))}
                                {timed.map((s) => (
                                    <AgendaBlock
                                        key={s.task.id}
                                        slot={s}
                                        categories={categories}
                                        draggingId={drag.draggingId}
                                        style={{
                                            top: topForMinutes(s.startMin),
                                            height: heightForSlot(s.startMin, s.endMin)
                                        }}
                                        onPointerDown={drag.onBlockPointerDown}
                                        onToggleDone={onToggleDone}
                                        toggleBusy={toggleBusyId === s.task.id}
                                        onViewTask={onViewTask}
                                    />
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>
        </>
    );
}

function AgendaBlock({
    slot,
    categories,
    style,
    compact,
    draggingId,
    onPointerDown,
    onToggleDone,
    toggleBusy,
    onViewTask
}: {
    slot: AgendaTaskSlot;
    categories: LifeTaskCategory[];
    style?: React.CSSProperties;
    compact?: boolean;
    draggingId: string | null;
    onPointerDown: (e: React.PointerEvent<HTMLElement>, slot: AgendaTaskSlot, accent: string) => void;
    onToggleDone: (task: LifeTask) => void;
    toggleBusy?: boolean;
    onViewTask: (id: string) => void;
}) {
    const accent = taskCategoryColor(slot.task, categories);
    const categoryLabel =
        slot.task.categoryLabel ?? categories.find((c) => c.id === slot.task.categoryId)?.label ?? null;
    const time =
        slot.task.dueTimeStart && !slot.allDay
            ? `${slot.task.dueTimeStart}${slot.task.dueTimeEnd ? ` – ${slot.task.dueTimeEnd}` : ''}`
            : null;
    const periodLabel = formatTaskPeriodOnCard(slot.task);
    const showPeriod =
        Boolean(slot.task.startDate) &&
        Boolean(slot.task.dueDate) &&
        String(slot.task.startDate).slice(0, 10) !== String(slot.task.dueDate).slice(0, 10);
    const isDragging = draggingId === slot.task.id;
    const isDone = normalizeTaskStatus(slot.task.status) === 'feita';
    const isGoogle = isGoogleCalendarTaskId(slot.task.id);
    const isGoogleTask = isGoogleAgendaTask(slot.task);
    const isMeetingLock = isGoogleMeetingLockTask(slot.task);
    const meetingTitle = displayGoogleAgendaTitle(
        slot.task.title,
        slot.task.googleCalendarLabel ?? '',
        GOOGLE_AGENDA_KIND.MEETING_LOCK
    );
    const readOnlyGoogle = isGoogle && !isGoogleTask;
    const calendarIcon = showCalendarSourceIcon(slot.task);

    return (
        <article
            className={`tarefas-agenda-block${compact ? ' tarefas-agenda-block--compact' : ''}${
                isDragging ? ' is-dragging' : ''
            }${isDone ? ' tarefas-agenda-block--done' : ''}${
                isMeetingLock
                    ? ' tarefas-agenda-block--meeting-lock'
                    : isGoogle && !isGoogleTask
                      ? ' tarefas-agenda-block--google'
                      : ''
            }`}
            style={{ '--agenda-block-accent': accent, ...style } as React.CSSProperties}
            onClick={(e) => e.stopPropagation()}
        >
            <span className="tarefas-agenda-block__accent" aria-hidden />
            {!isMeetingLock ? (
            <button
                type="button"
                className="tarefas-agenda-block__check"
                disabled={toggleBusy || (isGoogle && !isGoogleTask)}
                hidden={isGoogle && !isGoogleTask}
                aria-label={
                    isDone ? `Marcar «${slot.task.title}» como pendente` : `Concluir «${slot.task.title}»`
                }
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                    e.stopPropagation();
                    onToggleDone(slot.task);
                }}
            >
                <MaterialIcon
                    name={isDone ? 'check_circle' : 'radio_button_unchecked'}
                    variant="app"
                    opticalSize={20}
                    weight={isDone ? 480 : 400}
                    filled={isDone}
                />
            </button>
            ) : null}
            {isMeetingLock ? (
                <button
                    type="button"
                    className="tarefas-agenda-block__meeting"
                    onClick={() => onViewTask(slot.task.id)}
                >
                    <span className="tarefas-agenda-block__meeting-title">{meetingTitle || 'Reuniões · Trabalho'}</span>
                    {time ? <span className="tarefas-agenda-block__time">{time}</span> : null}
                </button>
            ) : (
                <button
                    type="button"
                    className="tarefas-agenda-block__body"
                    onPointerDown={(e) => {
                        if (readOnlyGoogle) return;
                        onPointerDown(e, slot, accent);
                    }}
                    onClick={() => {
                        if (readOnlyGoogle) onViewTask(slot.task.id);
                    }}
                >
                    <span className="tarefas-agenda-block__title">{slot.task.title}</span>
                    {categoryLabel && !calendarIcon ? (
                        <span
                            className="tarefas-agenda-block__cat"
                            style={{ '--agenda-block-accent': accent } as React.CSSProperties}
                        >
                            {categoryLabel}
                        </span>
                    ) : null}
                    {calendarIcon ? (
                        <GoogleCalendarHint label={slot.task.googleCalendarLabel ?? 'Google Calendar'} />
                    ) : null}
                    {time ? <span className="tarefas-agenda-block__time">{time}</span> : null}
                    {showPeriod && periodLabel ? (
                        <span className="tarefas-agenda-block__period">{periodLabel}</span>
                    ) : null}
                </button>
            )}
        </article>
    );
}

function GoogleCalendarHint({ label }: { label: string }) {
    const tip = label.includes('@') ? 'Outro calendário Google' : label;
    return (
        <span className="tarefas-agenda-block__google-hint" title={tip} aria-label={tip}>
            <MaterialIcon name="event" variant="app" opticalSize={14} weight={380} />
        </span>
    );
}