import { disciplinesForStudy, studyProgress } from './estudosStorage';
import type { EstudosStore } from '../types';

export type EstudosHomeStats = {
    courseCount: number;
    disciplineCount: number;
    inProgressCount: number;
    completedCount: number;
    averageProgress: number;
};

export function estudosHomeStats(store: EstudosStore): EstudosHomeStats {
    const courseCount = store.studies.length;
    let disciplineCount = 0;
    let inProgressCount = 0;
    let completedCount = 0;
    let progressSum = 0;

    for (const study of store.studies) {
        const discs = disciplinesForStudy(store, study.id);
        disciplineCount += discs.length;
        if (study.status === 'fazendo') inProgressCount += 1;
        if (study.status === 'concluido') completedCount += 1;
        progressSum += studyProgress(study, discs);
    }

    const averageProgress = courseCount > 0 ? Math.round(progressSum / courseCount) : 0;

    return {
        courseCount,
        disciplineCount,
        inProgressCount,
        completedCount,
        averageProgress
    };
}