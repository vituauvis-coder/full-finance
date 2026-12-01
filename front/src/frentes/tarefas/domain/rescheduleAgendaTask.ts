import { updateLifeTask } from '../api/tasks';
import { updateTripChecklistFromLifeTask } from '../api/tripChecklistTask';
import type { AgendaRescheduleAnchor } from './tarefasAgenda';
import { isTripChecklistTaskId } from './tripChecklistTasks';
import { formatMinutesAsTime } from './tarefasAgenda';
import type { LifeTask } from '../types';

/** Persiste data/horário na agenda (tarefas normais + checklist de viagens). */
export async function rescheduleAgendaTask(
    taskId: string,
    anchor: AgendaRescheduleAnchor,
    raw?: LifeTask | null
): Promise<void> {
    if (isTripChecklistTaskId(taskId)) {
        await updateTripChecklistFromLifeTask(taskId, {
            dueDate: anchor.dayKey
        });
        return;
    }
    if (!raw) throw new Error('Tarefa não encontrada');
    const hadRange =
        Boolean(raw.startDate) &&
        Boolean(raw.dueDate) &&
        String(raw.startDate).slice(0, 10) !== String(raw.dueDate).slice(0, 10);
    await updateLifeTask(taskId, {
        title: raw.title,
        categoryId: raw.categoryId,
        status: raw.status,
        priority: raw.priority,
        description: raw.description,
        subtasks: raw.subtasks,
        startDate: hadRange ? null : raw.startDate ? String(raw.startDate).slice(0, 10) : null,
        dueDate: anchor.dayKey,
        dueTimeStart: anchor.allDay ? null : formatMinutesAsTime(anchor.startMin),
        dueTimeEnd: anchor.allDay ? null : formatMinutesAsTime(anchor.endMin)
    });
}