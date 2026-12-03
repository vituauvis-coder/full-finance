import { cofrinhoMonthlyPaceToGoal } from '@motor/dinheiro/cofrinho-goal-pace.js';
import {
    getBucketGoalForYear,
    sumAllocatedByBucket,
    type CofrinhoApplication,
    type CofrinhoBucket,
    type CofrinhoBucketGoal
} from './cofrinhoAggregations';
import { cofrinhoGoalDeadlineFromGoal } from './cofrinhoGoalDeadline';
import { cofrinhoBucketRegisteredYield } from './cofrinhoSummaryStats';
import type { CofrinhoMonthlyBalance } from './cofrinhoMonthlyBalances';
import type { Movement } from '../../../lib/types/finance';

function roundMoney(n: number): number {
    return Math.round(n * 100) / 100;
}

export type CofrinhoGoalCardsTableTotals = {
    meta: number;
    contributed: number;
    accumulated: number;
    /** Soma do que falta até as metas (meta − total com rendimento), só caixinhas com meta no ano. */
    remainingToGoal: number;
    /** Soma dos ritmos mensais sugeridos (coluna Ritmo). */
    pacePerMonth: number;
    paceBucketCount: number;
};

/** Totais da tabela de caixinhas — mesma base de cálculo de cada linha. */
export function cofrinhoGoalCardsTableTotals(
    buckets: CofrinhoBucket[],
    applications: CofrinhoApplication[],
    expenses: Movement[],
    goals: CofrinhoBucketGoal[],
    monthlyBalances: CofrinhoMonthlyBalance[],
    goalYear: number,
    now: Date = new Date()
): CofrinhoGoalCardsTableTotals {
    let meta = 0;
    let contributed = 0;
    let accumulated = 0;
    let remainingToGoal = 0;
    let pacePerMonth = 0;
    let paceBucketCount = 0;

    for (const bucket of buckets ?? []) {
        const goal = getBucketGoalForYear(goals, bucket.id, goalYear);
        const target = goal ? Number(goal.targetAmount) || 0 : 0;
        const cont = sumAllocatedByBucket(expenses, bucket, applications, buckets);
        const rendeu = cofrinhoBucketRegisteredYield(bucket.id, monthlyBalances);
        const acc = roundMoney(cont + rendeu);

        contributed = roundMoney(contributed + cont);
        accumulated = roundMoney(accumulated + acc);

        if (target > 0) {
            meta = roundMoney(meta + target);
            const gap = roundMoney(Math.max(0, target - acc));
            remainingToGoal = roundMoney(remainingToGoal + gap);

            const deadlineIso = cofrinhoGoalDeadlineFromGoal(goal);
            const pace =
                deadlineIso && gap > 0.004
                    ? cofrinhoMonthlyPaceToGoal(target, acc, deadlineIso, now)
                    : null;
            if (pace && pace.perMonth > 0.004) {
                pacePerMonth = roundMoney(pacePerMonth + pace.perMonth);
                paceBucketCount += 1;
            }
        }
    }

    return {
        meta,
        contributed,
        accumulated,
        remainingToGoal,
        pacePerMonth,
        paceBucketCount
    };
}