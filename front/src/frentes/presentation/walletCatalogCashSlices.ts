import type { Account, FinanceData } from '../../lib/types/finance';
import { buildWalletCatalogGroups, type WalletCatalogFacet } from '../dinheiro/domain/walletCatalogGroups';
import { creditCardDueAmount } from '../dinheiro/domain/walletSummaryStats';
import { walletDisplayCashBalance } from '../dinheiro/domain/walletCashBalance';
import { roundMoneyHalfUp } from './canonicalMoney';

function cashFacet(facets: WalletCatalogFacet[]) {
    return facets.find((f) => f.kind === 'balance');
}

/** Saldo exibido no cartão da instituição na Carteira web (mesma regra que WalletCatalogInstitutionCard). */
export function buildWalletCatalogCashSlices(
    data: FinanceData,
    civilYear: number,
    monthIndex: number,
    asOf: Date
): Array<{ accountId: string; label: string; amount: number }> {
    const creditAmount = (card: Account) => creditCardDueAmount(card, data, civilYear, monthIndex);
    const groups = buildWalletCatalogGroups(data, civilYear, monthIndex, creditAmount);
    return groups.map((g) => {
        const cash = cashFacet(g.facets);
        const balanceAccount = cash?.account ?? g.primaryAccount;
        const amount = walletDisplayCashBalance(data, balanceAccount, {
            year: civilYear,
            monthIndex,
            asOf
        });
        return {
            accountId: String(g.id),
            label: (g.title ?? '').trim() || 'Conta',
            amount
        };
    });
}

export function sumWalletCatalogCashSlices(
    slices: Array<{ amount: number }>
): number {
    return roundMoneyHalfUp(slices.reduce((acc, s) => acc + s.amount, 0));
}