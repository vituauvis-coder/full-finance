import {
    expenseAllowsRecurrenceEditScope,
    expenseHasRecurrenceGroup
} from '@motor/dinheiro/expense-recurrence-siblings.js';
import type { Movement } from '../../../lib/types/finance';

export function expenseShowsRecurrenceEditScope(
    editing: Movement | null | undefined,
    allExpenses: Movement[] | undefined
): boolean {
    if (!editing) return false;
    return expenseAllowsRecurrenceEditScope(editing, allExpenses);
}

export function expenseEditHasFormalRecurrenceGroup(editing: Movement | null | undefined): boolean {
    return expenseHasRecurrenceGroup(editing);
}