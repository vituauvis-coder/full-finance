export type PopoverPlacement = 'below' | 'above';

export type PopCoords = { top: number; left: number; width: number; maxHeight: number };

const VIEWPORT_GUTTER = 8;
const GAP_FROM_TRIGGER = 8;
const MIN_POP_HEIGHT = 240;

type PopoverLayoutOpts = {
    widthPx: number;
    /** Altura desejada — o pop pode ficar menor e rolar se não couber na tela. */
    anchorHeightPx: number;
};

function spaceBelowTrigger(trigger: HTMLElement): number {
    const r = trigger.getBoundingClientRect();
    return window.innerHeight - VIEWPORT_GUTTER - (r.bottom + GAP_FROM_TRIGGER);
}

function spaceAboveTrigger(trigger: HTMLElement): number {
    const r = trigger.getBoundingClientRect();
    return r.top - GAP_FROM_TRIGGER - VIEWPORT_GUTTER;
}

export function resolvePopoverPlacement(trigger: HTMLElement, anchorHeightPx: number): PopoverPlacement {
    const below = spaceBelowTrigger(trigger);
    const above = spaceAboveTrigger(trigger);
    if (below >= anchorHeightPx) return 'below';
    if (above >= anchorHeightPx) return 'above';
    return below >= above ? 'below' : 'above';
}

export function popoverCoordsFromTrigger(
    trigger: HTMLElement,
    placement: PopoverPlacement,
    opts: PopoverLayoutOpts
): PopCoords {
    const width = Math.min(opts.widthPx, window.innerWidth - VIEWPORT_GUTTER * 2);
    const r = trigger.getBoundingClientRect();
    let left = r.left;
    if (left + width > window.innerWidth - VIEWPORT_GUTTER) {
        left = Math.max(VIEWPORT_GUTTER, window.innerWidth - VIEWPORT_GUTTER - width);
    }
    if (left < VIEWPORT_GUTTER) left = VIEWPORT_GUTTER;

    const below = spaceBelowTrigger(trigger);
    const above = spaceAboveTrigger(trigger);
    const available = placement === 'below' ? below : above;
    const maxHeight = Math.max(MIN_POP_HEIGHT, Math.min(opts.anchorHeightPx, Math.max(below, above)));

    let top =
        placement === 'below'
            ? r.bottom + GAP_FROM_TRIGGER
            : r.top - GAP_FROM_TRIGGER - maxHeight;

    if (top < VIEWPORT_GUTTER) top = VIEWPORT_GUTTER;
    const maxTop = window.innerHeight - VIEWPORT_GUTTER - maxHeight;
    if (top > maxTop) top = Math.max(VIEWPORT_GUTTER, maxTop);

    return { top, left, width, maxHeight };
}