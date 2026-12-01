import { ensureLifeTasksTable } from './life-tasks-table.js';
import { ensureLifeTaskCategoriesTable } from './life-task-categories-table.js';
import { ensureLifeProjectsTable } from './life-projects-table.js';

let ready = false;

export async function ensureTasksSchema() {
    if (ready) return;
    await ensureLifeTasksTable();
    await ensureLifeTaskCategoriesTable();
    await ensureLifeProjectsTable();
    ready = true;
}