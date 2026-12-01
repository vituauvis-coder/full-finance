import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { normalizeProjectBoardStatus } from '../domain/projectBoard';
import type { ProjectBoardStatus } from '../types';

type Ghost = {
    left: number;
    top: number;
    width: number;
    height: number;
    accent: string;
    title: string;
};

type Payload = {
    projectId: string;
    fromColumn: ProjectBoardStatus;
    accent: string;
    title: string;
};

type Session = {
    pointerId: number;
    startX: number;
    startY: number;
    grabX: number;
    grabY: number;
    moved: boolean;
    blockWidth: number;
    blockHeight: number;
    payload: Payload;
};

const DRAG_THRESHOLD_PX = 5;
const HUB_COLUMN_SEL = '.tarefas-projeto-board--projects .tarefas-projeto-board__col[data-col]';

function columnFromElement(el: Element | null | undefined): ProjectBoardStatus | null {
    const col = el?.closest?.(HUB_COLUMN_SEL);
    if (!(col instanceof HTMLElement)) return null;
    const key = col.dataset.col;
    return key ? normalizeProjectBoardStatus(key) : null;
}

function resolveColumn(clientX: number, clientY: number): ProjectBoardStatus | null {
    const fromHit = columnFromElement(document.elementFromPoint(clientX, clientY));
    if (fromHit) return fromHit;

    let best: { key: ProjectBoardStatus; area: number } | null = null;
    const cols = document.querySelectorAll<HTMLElement>(HUB_COLUMN_SEL);
    for (const col of cols) {
        const r = col.getBoundingClientRect();
        if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) continue;
        const key = normalizeProjectBoardStatus(col.dataset.col ?? '');
        const area = r.width * r.height;
        if (!best || area < best.area) best = { key, area };
    }
    return best?.key ?? null;
}

export function useProjetoKanbanDrag(opts: {
    onOpenProject: (id: string) => void;
    onMoveProject: (projectId: string, column: ProjectBoardStatus) => void | Promise<void>;
}) {
    const onOpenRef = useRef(opts.onOpenProject);
    const onMoveRef = useRef(opts.onMoveProject);
    onOpenRef.current = opts.onOpenProject;
    onMoveRef.current = opts.onMoveProject;

    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [hoverColumn, setHoverColumn] = useState<ProjectBoardStatus | null>(null);
    const [ghost, setGhost] = useState<Ghost | null>(null);

    const sessionRef = useRef<Session | null>(null);
    const captureElRef = useRef<HTMLElement | null>(null);
    const listenersOnRef = useRef(false);
    const lastDropColumnRef = useRef<ProjectBoardStatus | null>(null);
    const detachListenersRef = useRef<() => void>(() => {});
    const attachListenersRef = useRef<() => void>(() => {});

    const endSession = useCallback(() => {
        const captureEl = captureElRef.current;
        const session = sessionRef.current;
        sessionRef.current = null;
        setDraggingId(null);
        setHoverColumn(null);
        setGhost(null);
        lastDropColumnRef.current = null;
        document.body.classList.remove('tarefas-projeto-kanban--dragging');
        captureElRef.current = null;
        if (captureEl && session) {
            try {
                captureEl.releasePointerCapture(session.pointerId);
            } catch {
                /* ok */
            }
        }
    }, []);

    useEffect(() => {
        const onMove = (e: PointerEvent) => {
            const s = sessionRef.current;
            if (!s || e.pointerId !== s.pointerId) return;

            if (!s.moved) {
                const dx = e.clientX - s.startX;
                const dy = e.clientY - s.startY;
                if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
                s.moved = true;
                setDraggingId(s.payload.projectId);
                lastDropColumnRef.current = normalizeProjectBoardStatus(s.payload.fromColumn);
                document.body.classList.add('tarefas-projeto-kanban--dragging');
            }

            e.preventDefault();
            const col = resolveColumn(e.clientX, e.clientY);
            if (col) lastDropColumnRef.current = col;
            setHoverColumn(col);
            setGhost({
                left: e.clientX - s.grabX,
                top: e.clientY - s.grabY,
                width: s.blockWidth,
                height: s.blockHeight,
                accent: s.payload.accent,
                title: s.payload.title
            });
        };

        const onUp = (e: PointerEvent) => {
            const s = sessionRef.current;
            if (!s || e.pointerId !== s.pointerId) return;

            detachListenersRef.current();

            if (!s.moved) {
                endSession();
                onOpenRef.current(s.payload.projectId);
                return;
            }

            e.preventDefault();
            const projectId = s.payload.projectId;
            const from = normalizeProjectBoardStatus(s.payload.fromColumn);
            const drop =
                lastDropColumnRef.current ?? resolveColumn(e.clientX, e.clientY) ?? null;
            const col = drop ? normalizeProjectBoardStatus(drop) : null;
            endSession();
            if (col && col !== from) {
                void Promise.resolve(onMoveRef.current(projectId, col));
            }
        };

        const onBlur = () => {
            const s = sessionRef.current;
            if (!s) return;
            detachListenersRef.current();
            if (s.moved && lastDropColumnRef.current) {
                const from = normalizeProjectBoardStatus(s.payload.fromColumn);
                const col = normalizeProjectBoardStatus(lastDropColumnRef.current);
                const projectId = s.payload.projectId;
                endSession();
                if (col !== from) {
                    void Promise.resolve(onMoveRef.current(projectId, col));
                }
                return;
            }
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

    const onCardPointerDown = useCallback(
        (e: React.PointerEvent<HTMLElement>, payload: Payload, width: number, height: number) => {
            if (e.button !== 0) return;
            if ((e.target as HTMLElement).closest('.tarefas-projeto-board__card-menu')) return;

            if (sessionRef.current) {
                detachListenersRef.current();
                endSession();
            }

            const el = e.currentTarget;
            captureElRef.current = el;
            const rect = el.getBoundingClientRect();
            lastDropColumnRef.current = normalizeProjectBoardStatus(payload.fromColumn);

            sessionRef.current = {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                grabX: e.clientX - rect.left,
                grabY: e.clientY - rect.top,
                moved: false,
                blockWidth: width,
                blockHeight: height,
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

    const DragGhost =
        ghost &&
        createPortal(
            <div
                className="tarefas-projeto-kanban-ghost"
                style={
                    {
                        left: ghost.left,
                        top: ghost.top,
                        width: ghost.width,
                        height: ghost.height,
                        '--tarefas-projeto-card-accent': ghost.accent
                    } as React.CSSProperties
                }
                aria-hidden
            >
                <span className="tarefas-projeto-kanban-ghost__title">{ghost.title}</span>
            </div>,
            document.body
        );

    return {
        draggingId,
        hoverColumn,
        DragGhost,
        onCardPointerDown
    };
}