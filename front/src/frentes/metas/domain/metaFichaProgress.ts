import { metaTaskProgress } from '@motor/metas/goal-detail-json.js';
import type { LifeGoal, MetaTask } from '../types';

export function metaFichaProgress(goal: Pick<LifeGoal, 'tasks' | 'progressPercent'>) {
    const t = metaTaskProgress(goal.tasks);
    if (t.total > 0) {
        return {
            percent: t.percent ?? 0,
            milestoneLabel: `${t.done}/${t.total}`,
            fromTasks: true
        };
    }
    return {
        percent: Math.round(Number(goal.progressPercent) || 0),
        milestoneLabel: 'Sem marcos',
        fromTasks: false
    };
}

export function tasksWithSyncedProgress(tasks: MetaTask[]) {
    const t = metaTaskProgress(tasks);
    return {
        tasks,
        progressPercent: t.total > 0 ? (t.percent ?? 0) : undefined
    };
}