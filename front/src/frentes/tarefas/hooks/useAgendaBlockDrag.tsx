import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    AGENDA_HOUR_END,
    AGENDA_HOUR_START,
    minutesFromCanvasOffsetY,
    topForMinutes,
    type AgendaRescheduleAnchor,
    type AgendaTaskSlot
} from '../domain/tarefasAgenda';
import type { LifeTask } from '../types';

type Ghost = {
    left: number;
    top: number;
    width: number;
    height: number;
    accent: string;
    title: string;
};

type BlockDragPayload = {
    taskId: string;
    dayKey: string;
    startMin: number;
    endMin: number;
    allDay: boolean;
    durationMin: number;
    accent: string;
    title: string;
    /** Arraste a partir do rail (sem data). */
    fromBacklog?: boolean;
};

type Session = {
    pointerId: number;
    startX: number;
    startY: number;
    grabY: number;
    moved: boolean;
    blockHeight: number;
    blockWidth: number;
    payload: BlockDragPayload;
};

const DRAG_THRESHOLD_PX = 4;
const SLOT_CLICK_BLOCK_MS = 180;

function previewKey(p: AgendaRescheduleAnchor) {
    return `${p.dayKey}|${p.allDay}|${p.startMin}|${p.endMin}`;
}

function resolveDrop(
    clientX: number,
    clientY: number,
    payload: BlockDragPayload,
    canvasHeight: number
): AgendaRescheduleAnchor {
    const cols = document.querySelectorAll<HTMLElement>('.tarefas-agenda-grid__col[data-day-key]');
    for (const col of cols) {
        const colRect = col.getBoundingClientRect();
        if (clientX < colRect.left || clientX > colRect.right || clientY < colRect.top || clientY > colRect.bottom) {
            continue;
        }

        const dayKey = col.dataset.dayKey ?? payload.dayKey;
        const allday = col.querySelector<HTMLElement>('.tarefas-agenda-grid__allday');
        const canvas = col.querySelector<HTMLElement>('.tarefas-agenda-grid__canvas');
        const alldayRect = allday?.getBoundingClientRect();

        if (alldayRect && clientY <= alldayRect.bottom + 2) {
            return {
                dayKey,
                startMin: AGENDA_HOUR_START * 60,
                endMin: AGENDA_HOUR_START * 60 + Math.max(30, payload.durationMin),
                allDay: true
            };
        }

        if (canvas) {
            const canvasRect = canvas.getBoundingClientRect();
            const y = Math.max(0, clientY - canvasRect.top);
            const startMin = minutesFromCanvasOffsetY(y, canvasHeight, 15);
            const endMin = Math.min(startMin + Math.max(30, payload.durationMin), AGENDA_HOUR_END * 60);
            return { dayKey, startMin, endMin, allDay: false };
        }

        return {
            dayKey,
            startMin: payload.startMin,
            endMin: payload.endMin,
            allDay: payload.allDay
        };
    }

    return {
        dayKey: payload.dayKey,
        startMin: payload.startMin,
        endMin: payload.endMin,
        allDay: payload.allDay
    };
}

function ghostForDrop(next: AgendaRescheduleAnchor, clientX: number, clientY: number, session: Session): Ghost {
    let ghostTop = clientY - session.grabY;
    let ghostLeft = clientX - session.blockWidth * 0.35;
    const col = document.querySelector<HTMLElement>(`.tarefas-agenda-grid__col[data-day-key="${next.dayKey}"]`);
    if (col) {
        const colRect = col.getBoundingClientRect();
        ghostLeft = colRect.left + Math.max(4, (colRect.width - session.blockWidth) * 0.08);
        if (!next.allDay) {
            const canvas = col.querySelector<HTMLElement>('.tarefas-agenda-grid__canvas');
            if (canvas) {
                ghostTop = canvas.getBoundingClientRect().top + topForMinutes(next.startMin);
            }
        } else {
            const allday = col.querySelector<HTMLElement>('.tarefas-agenda-grid__allday');
            if (allday) ghostTop = allday.getBoundingClientRect().top + 4;
        }
    }
    return {
        left: ghostLeft,
        top: ghostTop,
        width: session.blockWidth,
        height: session.blockHeight,
        accent: session.payload.accent,
        title: session.payload.title
    };
}

export type { AgendaRescheduleAnchor } from '../domain/tarefasAgenda';

export function useAgendaBlockDrag(opts: {
    canvasHeight: number;
    onViewTask: (id: string) => void;
    onReschedule: (taskId: string, anchor: AgendaRescheduleAnchor) => void;
}) {
    const canvasHeightRef = useRef(opts.canvasHeight);
    canvasHeightRef.current = opts.canvasHeight;
    const onViewRef = useRef(opts.onViewTask);
    const onRescheduleRef = useRef(opts.onReschedule);
    onViewRef.current = opts.onViewTask;
    onRescheduleRef.current = opts.onReschedule;

    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [ghost, setGhost] = useState<Ghost | null>(null);
    const [preview, setPreview] = useState<AgendaRescheduleAnchor | null>(null);

    const sessionRef = useRef<Session | null>(null);
    const captureElRef = useRef<HTMLElement | null>(null);
    const lastPreviewKeyRef = useRef<string | null>(null);
    const blockSlotClickUntilRef = useRef(0);
    const rafRef = useRef<number | null>(null);
    const pendingPointerRef = useRef<PointerEvent | null>(null);
    const listenersOnRef = useRef(false);
    const attachListenersRef = useRef<() => void>(() => {});
    const detachListenersRef = useRef<() => void>(() => {});

    const endSession = useCallback(() => {
        if (rafRef.current != null) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        pendingPointerRef.current = null;
        lastPreviewKeyRef.current = null;

        const cap = captureElRef.current;
        const s = sessionRef.current;
        if (cap && s) {
            try {
                if (cap.hasPointerCapture(s.pointerId)) cap.releasePointerCapture(s.pointerId);
            } catch {
                /* ok */
            }
        }
        captureElRef.current = null;
        sessionRef.current = null;

        setDraggingId(null);
        setGhost(null);
        setPreview(null);
        document.body.classList.remove('tarefas-agenda--dragging');
    }, []);

    useEffect(() => {
        const flushPointerFrame = () => {
            rafRef.current = null;
            const e = pendingPointerRef.current;
            const s = sessionRef.current;
            if (!e || !s || e.pointerId !== s.pointerId) return;

            const next = resolveDrop(e.clientX, e.clientY, s.payload, canvasHeightRef.current);
            const key = previewKey(next);
            if (key !== lastPreviewKeyRef.current) {
                lastPreviewKeyRef.current = key;
                setPreview(next);
            }
            setGhost(ghostForDrop(next, e.clientX, e.clientY, s));
        };

        const onMove = (e: PointerEvent) => {
            const s = sessionRef.current;
            if (!s || e.pointerId !== s.pointerId) return;

            if (!s.moved) {
                const dx = e.clientX - s.startX;
                const dy = e.clientY - s.startY;
                if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
                s.moved = true;
                setDraggingId(s.payload.taskId);
                document.body.classList.add('tarefas-agenda--dragging');
                pendingPointerRef.current = e;
                flushPointerFrame();
                return;
            }

            e.preventDefault();
            pendingPointerRef.current = e;
            flushPointerFrame();
        };

        const onUp = (e: PointerEvent) => {
            const s = sessionRef.current;
            if (!s || e.pointerId !== s.pointerId) return;

            detachListenersRef.current();

            if (rafRef.current != null) {
                cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
            }

            if (!s.moved) {
                if (!s.payload.fromBacklog) onViewRef.current(s.payload.taskId);
            } else {
                e.preventDefault();
                blockSlotClickUntilRef.current = Date.now() + SLOT_CLICK_BLOCK_MS;
                const drop = resolveDrop(e.clientX, e.clientY, s.payload, canvasHeightRef.current);
                const changed =
                    s.payload.fromBacklog ||
                    drop.dayKey !== s.payload.dayKey ||
                    drop.allDay !== s.payload.allDay ||
                    Math.abs(drop.startMin - s.payload.startMin) >= 1;
                if (changed) onRescheduleRef.current(s.payload.taskId, drop);
            }
            endSession();
        };

        const onBlur = () => {
            if (!sessionRef.current) return;
            detachListenersRef.current();
            endSession();
        };

        detachListenersRef.current = () => {
            if (!listenersOnRef.current) return;
            listenersOnRef.current = false;
            window.removeEventListener('pointermove', onMove, true);
            window.removeEventListener('pointerup', onUp, true);
            window.removeEventListener('pointercancel', onUp, true);
            window.removeEventListener('blur', onBlur);
        };

        attachListenersRef.current = () => {
            if (listenersOnRef.current) return;
            listenersOnRef.current = true;
            window.addEventListener('pointermove', onMove, true);
            window.addEventListener('pointerup', onUp, true);
            window.addEventListener('pointercancel', onUp, true);
            window.addEventListener('blur', onBlur);
        };

        return () => {
            detachListenersRef.current();
            endSession();
        };
    }, [endSession]);

    const startSession = useCallback(
        (
            e: React.PointerEvent<HTMLElement>,
            payload: BlockDragPayload,
            height: number,
            width: number,
            grabY: number
        ) => {
            if (sessionRef.current) {
                detachListenersRef.current();
                endSession();
            }

            const el = e.currentTarget;
            captureElRef.current = el;
            sessionRef.current = {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                grabY,
                moved: false,
                blockHeight: height,
                blockWidth: width,
                payload
            };

            try {
                el.setPointerCapture(e.pointerId);
            } catch {
                /* ok */
            }

            attachListenersRef.current();
            e.preventDefault();
        },
        [endSession]
    );

    const onBlockPointerDown = useCallback(
        (e: React.PointerEvent<HTMLElement>, slot: AgendaTaskSlot, accent: string) => {
            if (e.button !== 0) return;
            if (sessionRef.current) {
                detachListenersRef.current();
                endSession();
            }

            const el = e.currentTarget;
            const rect = el.getBoundingClientRect();
            startSession(
                e,
                {
                    taskId: slot.task.id,
                    dayKey: slot.dayKey,
                    startMin: slot.startMin,
                    endMin: slot.endMin,
                    allDay: slot.allDay,
                    durationMin: Math.max(30, slot.endMin - slot.startMin),
                    accent,
                    title: slot.task.title
                },
                rect.height,
                rect.width,
                e.clientY - rect.top
            );
        },
        [startSession]
    );

    const onBacklogPointerDown = useCallback(
        (e: React.PointerEvent<HTMLElement>, task: LifeTask, accent: string) => {
            if (e.button !== 0) return;
            const el = e.currentTarget;
            const rect = el.getBoundingClientRect();
            startSession(
                e,
                {
                    taskId: task.id,
                    dayKey: '',
                    startMin: AGENDA_HOUR_START * 60,
                    endMin: AGENDA_HOUR_START * 60 + 60,
                    allDay: false,
                    durationMin: 60,
                    accent,
                    title: task.title,
                    fromBacklog: true
                },
                Math.max(36, rect.height),
                Math.max(120, rect.width),
                rect.height * 0.45
            );
        },
        [startSession]
    );

    const DragGhost =
        ghost &&
        createPortal(
            <div
                className="tarefas-agenda-drag-ghost"
                style={
                    {
                        left: ghost.left,
                        top: ghost.top,
                        width: ghost.width,
                        height: ghost.height,
                        '--agenda-block-accent': ghost.accent
                    } as React.CSSProperties
                }
                aria-hidden
            >
                <span className="tarefas-agenda-drag-ghost__title">{ghost.title}</span>
            </div>,
            document.body
        );

    const shouldBlockSlotClick = useCallback(() => Date.now() < blockSlotClickUntilRef.current, []);

    return {
        draggingId,
        preview,
        DragGhost,
        onBlockPointerDown,
        onBacklogPointerDown,
        shouldBlockSlotClick,
        onBlockPointerMove: useCallback(() => {}, []),
        onBlockPointerUp: useCallback(() => {}, []),
        onBlockPointerCancel: useCallback(() => {}, [])
    };
}