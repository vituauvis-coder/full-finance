import {
    cofrinhoGoalMonthsUntilDeadline,
    cofrinhoMonthlyPaceToGoal
} from '@motor/dinheiro/cofrinho-goal-pace.js';
import type { Account, Movement } from '../../lib/types/finance';
import type { CofrinhoApplication, CofrinhoBucket, CofrinhoBucketGoal } from '../dinheiro/domain/cofrinhoAggregations';
import { getBucketGoalForYear } from '../dinheiro/domain/cofrinhoAggregations';
import { collectCofrinhoInflowEvents } from '../dinheiro/domain/cofrinhoInflowEvents';
import type { CofrinhoTripPayloadOutflow } from '../dinheiro/domain/cofrinhoLedgerRows';
import { computeCofrinhoLedgerNetThroughMonth } from '../dinheiro/domain/cofrinhoLedgerNet';
import {
    cofrinhoBucketYieldThroughMonth,
    cofrinhoBucketRegisteredYield
} from '../dinheiro/domain/cofrinhoSummaryStats';
import {
    cofrinhoGoalDeadlineFromGoal,
    formatCofrinhoGoalDeadlineLabel
} from '../dinheiro/domain/cofrinhoGoalDeadline';
import type { CofrinhoMonthlyBalance } from '../dinheiro/domain/cofrinhoMonthlyBalances';

function roundMoney(n: number): number {
    return Math.round(n * 100) / 100;
}

export type CofrinhoBucketReadProgress = {
    netContributed: number;
    balanceWithYield: number;
    registeredYieldAllTime: number;
    yieldThroughMonth: number;
    progressFraction: number;
    remaining: number;
    averageMonthlyContribution: number;
    requiredMonthlyPace: number | null;
    monthsUntilDeadline: number | null;
    goalAchieved: boolean;
    deadlineExpired: boolean;
    targetAmount: number;
    deadlineIso: string | null;
    deadlineLabel: string;
};

/** Paridade `CofrinhoBucketStatsMockEngine.progress` (Apple) + metas web. */
export function computeCofrinhoBucketReadProgress(
    bucket: CofrinhoBucket,
    buckets: CofrinhoBucket[],
    applications: CofrinhoApplication[],
    expenses: Movement[],
    monthlyBalances: CofrinhoMonthlyBalance[],
    accounts: Account[],
    tripPayload: CofrinhoTripPayloadOutflow[],
    goals: CofrinhoBucketGoal[],
    goalYear: number,
    throughYearMonth: string,
    now = new Date()
): CofrinhoBucketReadProgress {
    const net = computeCofrinhoLedgerNetThroughMonth({
        bucketId: bucket.id,
        throughYearMonth,
        buckets,
        applications,
        expenses,
        accounts,
        tripPayloadOutflows: tripPayload
    });
    const yieldThrough = cofrinhoBucketYieldThroughMonth(bucket.id, throughYearMonth, monthlyBalances);
    const balanceWithYield = roundMoney(Math.max(0, net + yieldThrough));
    const registeredYieldAllTime = cofrinhoBucketRegisteredYield(bucket.id, monthlyBalances);

    const goal = getBucketGoalForYear(goals, bucket.id, goalYear);
    const targetAmount = goal ? Number(goal.targetAmount) || 0 : 0;
    const deadlineIso = goal ? cofrinhoGoalDeadlineFromGoal(goal) : null;
    const deadlineLabel = deadlineIso ? formatCofrinhoGoalDeadlineLabel(deadlineIso) : '';

    const remaining = roundMoney(Math.max(0, targetAmount - balanceWithYield));
    const progressFraction =
        targetAmount > 0 ? Math.min(1, Math.max(0, balanceWithYield / targetAmount)) : 0;

    const inflows = collectCofrinhoInflowEvents(buckets, applications, expenses).filter(
        (ev) => ev.bucketId === bucket.id && ev.yearMonth <= throughYearMonth
    );
    const monthsWithMovement = new Set(inflows.map((ev) => ev.yearMonth)).size;
    const grossIn = inflows.reduce((s, ev) => s + ev.amount, 0);
    const averageMonthlyContribution =
        monthsWithMovement > 0 ? roundMoney(grossIn / monthsWithMovement) : 0;

    const pace =
        targetAmount > 0 && deadlineIso
            ? cofrinhoMonthlyPaceToGoal(targetAmount, balanceWithYield, deadlineIso, now)
            : null;
    const monthsLeft =
        deadlineIso && !pace
            ? cofrinhoGoalMonthsUntilDeadline(deadlineIso, now)
            : (pace?.monthsLeft ?? null);

    const goalAchieved = targetAmount > 0 && remaining <= 0.004;
    const expired =
        targetAmount > 0 &&
        !goalAchieved &&
        Boolean(deadlineIso) &&
        monthsLeft == null;

    return {
        netContributed: net,
        balanceWithYield,
        registeredYieldAllTime,
        yieldThroughMonth: yieldThrough,
        progressFraction,
        remaining,
        averageMonthlyContribution,
        requiredMonthlyPace: pace ? roundMoney(pace.perMonth) : null,
        monthsUntilDeadline: goalAchieved ? 0 : monthsLeft,
        goalAchieved,
        deadlineExpired: expired,
        targetAmount,
        deadlineIso,
        deadlineLabel
    };
}