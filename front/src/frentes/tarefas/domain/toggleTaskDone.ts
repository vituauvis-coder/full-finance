import { updateLifeTask } from '../api/tasks';
import { updateTripChecklistFromLifeTask } from '../api/tripChecklistTask';
import { normalizeTaskStatus } from './taskStatuses';
import { isTripChecklistTaskId } from './tripChecklistTasks';
import type { LifeTask } from '../types';

export async function toggleTaskDone(task: LifeTask): Promise<void> {
    const isDone = normalizeTaskStatus(task.status) === 'feita';
    const nextDone = !isDone;
    if (isTripChecklistTaskId(task.id)) {
        await updateTripChecklistFromLifeTask(task.id, {
            done: nextDone,
            title: task.title
        });
        return;
    }
    await updateLifeTask(task.id, { status: nextDone ? 'feita' : 'a_fazer' });
}