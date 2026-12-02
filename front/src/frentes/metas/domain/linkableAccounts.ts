import type { Account } from '../../../lib/types/finance';
import { isCardAccountType } from '../../../lib/accounts';

export function accountsLinkableToGoal(accounts: Account[]): Account[] {
    return accounts.filter((acc) => acc && !isCardAccountType(acc.type));
}

export function linkedAccountLabel(accounts: Account[], ids: string[]): string {
    const linked = ids
        .map((id) => accounts.find((a) => a.id === id))
        .filter((a): a is Account => Boolean(a));
    if (linked.length === 0) return '—';
    if (linked.length === 1) return linked[0].name;
    const extra = linked.length - 1;
    return `${linked[0].name} · +${extra}`;
}