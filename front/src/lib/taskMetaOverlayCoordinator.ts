/** Um popover de meta (select, data) aberto por vez. */
let activeClose: (() => void) | null = null;

export function requestTaskMetaOverlayOpen(closeSelf: () => void) {
    if (activeClose && activeClose !== closeSelf) activeClose();
    activeClose = closeSelf;
}

export function releaseTaskMetaOverlay(closeSelf: () => void) {
    if (activeClose === closeSelf) activeClose = null;
}