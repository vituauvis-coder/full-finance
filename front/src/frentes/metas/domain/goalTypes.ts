import { GOAL_TYPES, normalizeGoalTypeKey, goalTypeMeta } from '@motor/metas/goal-types.js';
import type { LifeGoalType } from '../types';

export { GOAL_TYPES, normalizeGoalTypeKey, goalTypeMeta };

export const GOAL_TYPE_OPTIONS = Object.entries(GOAL_TYPES).map(([value, meta]) => ({
    value: value as LifeGoalType,
    ...meta
}));