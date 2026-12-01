import {
    PROJECT_BOARD_COLUMNS,
    PROJECT_BOARD_KEYS,
    normalizeProjectBoardStatus,
    projectBoardLabel,
    projectBoardAccent,
    normalizeProjectPriority
} from '@motor/tarefas/project-board.js';
import type { ProjectBoardStatus } from '../types';

export {
    PROJECT_BOARD_COLUMNS,
    PROJECT_BOARD_KEYS,
    normalizeProjectBoardStatus,
    projectBoardLabel,
    projectBoardAccent,
    normalizeProjectPriority
};

export const PROJECT_BOARD_ORDER = PROJECT_BOARD_KEYS as ProjectBoardStatus[];

export function filterTasksForProject(tasks: { projectId?: string | null }[], projectId: string) {
    return tasks.filter((t) => t.projectId === projectId);
}

export function filterQuickTasks<T extends { projectId?: string | null }>(tasks: T[]): T[] {
    return tasks.filter((t) => !t.projectId);
}