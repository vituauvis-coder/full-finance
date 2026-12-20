import type { Movement } from '../../../lib/types/finance';

/** Escopo de despesas no hero Cofrinhos — alinha `useCofrinhosPageModel` (web). */
export function cofrinhoExpensesForUser(expenses: Movement[], userId: string): Movement[] {
    const uid = String(userId ?? '').trim();
    const list = expenses ?? [];
    if (!uid) return list;
    return list.filter((e) => {
        const owner = String((e as Movement & { userId?: string }).userId ?? '').trim();
        return !owner || owner === uid;
    });
}