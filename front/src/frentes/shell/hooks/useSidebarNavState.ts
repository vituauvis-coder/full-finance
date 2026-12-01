import { useEffect, useState } from 'react';
import { SIDEBAR_GROUPS } from '../config/sidebarNav';

export type SidebarGroupId = (typeof SIDEBAR_GROUPS)[number]['id'];

const GROUP_IDS = SIDEBAR_GROUPS.map((g) => g.id) as SidebarGroupId[];

function groupForPage(pageId: string | null | undefined): SidebarGroupId | null {
    if (!pageId) return null;
    for (const group of SIDEBAR_GROUPS) {
        if (group.pages.includes(pageId)) return group.id;
    }
    return null;
}

function openOnly(id: SidebarGroupId): Record<SidebarGroupId, boolean> {
    return Object.fromEntries(GROUP_IDS.map((gid) => [gid, gid === id])) as Record<SidebarGroupId, boolean>;
}

function initialOpen(pageId: string | null | undefined): Record<SidebarGroupId, boolean> {
    const active = groupForPage(pageId);
    if (active) return openOnly(active);
    return openOnly('financas');
}

export function useSidebarNavState(pageId: string | null | undefined) {
    const [open, setOpen] = useState(() => initialOpen(pageId));

    useEffect(() => {
        if (!pageId) return;
        const active = groupForPage(pageId);
        if (!active) return;
        setOpen(openOnly(active));
    }, [pageId]);

    const toggle = (id: SidebarGroupId) => {
        setOpen((prev) => {
            if (prev[id]) {
                return { ...prev, [id]: false };
            }
            return openOnly(id);
        });
    };

    const reveal = (id: SidebarGroupId) => {
        setOpen(openOnly(id));
    };

    return { open, toggle, reveal };
}