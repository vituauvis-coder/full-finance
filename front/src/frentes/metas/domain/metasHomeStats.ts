import { goalProgressPercent, goalSavedAmount } from './goalProgress';
import type { LifeGoal } from '../types';

export type MetasHomeStats = {
    count: number;
    totalSaved: number;
    totalTarget: number;
    averageProgress: number;
};

export function metasHomeStats(goals: LifeGoal[]): MetasHomeStats {
    if (!goals.length) {
        return { count: 0, totalSaved: 0, totalTarget: 0, averageProgress: 0 };
    }
    let totalSaved = 0;
    let totalTarget = 0;
    let progressSum = 0;
    for (const g of goals) {
        const saved = goalSavedAmount(g.currentAmount);
        const target = Math.max(0, Number(g.targetAmount) || 0);
        totalSaved += saved;
        totalTarget += target;
        progressSum += goalProgressPercent(saved, target);
    }
    return {
        count: goals.length,
        totalSaved,
        totalTarget,
        averageProgress: progressSum / goals.length
    };
}