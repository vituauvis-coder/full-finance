const BULLET = '• ';

export function lineBounds(value: string, cursor: number): { start: number; end: number } {
    const start = value.lastIndexOf('\n', Math.max(0, cursor - 1)) + 1;
    const nextBreak = value.indexOf('\n', cursor);
    const end = nextBreak === -1 ? value.length : nextBreak;
    return { start, end };
}

export function lineAt(value: string, cursor: number): string {
    const { start, end } = lineBounds(value, cursor);
    return value.slice(start, end);
}

export function stripLeadingMarker(line: string): string {
    return line.replace(/^(\s*)([-*•])\s*/, '$1');
}

export function isBulletLine(line: string): boolean {
    return /^\s*•\s/.test(line);
}

export function bulletizeLine(line: string): string {
    const stripped = stripLeadingMarker(line);
    const indent = stripped.match(/^(\s*)/)?.[1] ?? '';
    const body = stripped.slice(indent.length);
    return `${indent}${BULLET}${body}`;
}

/** "- " ou "* " no início da linha → marcador. */
export function tryMarkerShortcut(value: string, cursor: number): { value: string; cursor: number } | null {
    const { start } = lineBounds(value, cursor);
    const prefix = value.slice(start, cursor);
    if (prefix !== '-' && prefix !== '*') return null;
    const next = value.slice(0, start) + BULLET + value.slice(cursor);
    return { value: next, cursor: start + BULLET.length };
}

/** Enter em linha com marcador → nova linha com • */
export function tryBulletEnter(value: string, cursor: number): { value: string; cursor: number } | null {
    const line = lineAt(value, cursor);
    const match = line.match(/^(\s*)•\s(.*)$/);
    if (!match) return null;
    const { start, end } = lineBounds(value, cursor);
    const atEnd = cursor >= end;
    if (!atEnd && cursor > start) return null;
    const indent = match[1];
    const insert = `\n${indent}${BULLET}`;
    const next = value.slice(0, cursor) + insert + value.slice(cursor);
    return { value: next, cursor: cursor + insert.length };
}

export function applyBulletToSelection(value: string, start: number, end: number): { value: string; cursor: number } {
    const sliceStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const sliceEnd = end === start ? value.length : value.indexOf('\n', end);
    const blockEnd = sliceEnd === -1 ? value.length : sliceEnd;
    const block = value.slice(sliceStart, blockEnd);
    const lines = block.split('\n');
    const nextLines = lines.map((line) => (line.trim() === '' ? `${BULLET}` : bulletizeLine(line)));
    const replacement = nextLines.join('\n');
    const next = value.slice(0, sliceStart) + replacement + value.slice(blockEnd);
    const cursor = sliceStart + replacement.length;
    return { value: next, cursor };
}

export function wrapSelection(value: string, start: number, end: number, before: string, after: string) {
    const selected = value.slice(start, end);
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    const cursor = start + before.length + selected.length + after.length;
    return { value: next, cursor };
}