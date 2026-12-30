import { useEffect, useState } from 'react';
import { fetchFinanceData } from '../../dinheiro/api/finance';
import { isCreditCardType, isPixBankAccountType } from '../../../lib/accounts';
import type { TripCreditAccountOption } from '../components/orcamento/ExpenseRow';

export type TripBankAccountOption = { id: string; name: string };

type FinanceAccount = {
    id: string;
    name?: string;
    type?: string;
    closeDay?: number | null;
    dueDay?: number | null;
    closingDay?: number | null;
    dueDate?: number | null;
};

export function useTripFinanceAccounts(enabled = true) {
    const [creditAccounts, setCreditAccounts] = useState<TripCreditAccountOption[]>([]);
    const [bankAccounts, setBankAccounts] = useState<TripBankAccountOption[]>([]);
    const [loading, setLoading] = useState(enabled);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!enabled) {
            setLoading(false);
            setError(null);
            return;
        }
        let cancelled = false;
        setLoading(true);
        void fetchFinanceData()
            .then((data) => {
                if (cancelled) return;
                const accounts = (data.userAccounts ?? []) as FinanceAccount[];
                setCreditAccounts(
                    accounts
                        .filter((account) => isCreditCardType(account.type))
                        .map((account) => ({
                            id: account.id,
                            name: account.name || 'Cartão',
                            closeDay: account.closeDay ?? account.closingDay ?? null,
                            dueDay: account.dueDay ?? account.dueDate ?? null
                        }))
                );
                setBankAccounts(
                    accounts
                        .filter((account) => isPixBankAccountType(account.type))
                        .map((account) => ({ id: account.id, name: account.name || 'Conta' }))
                );
                setError(null);
            })
            .catch((err) => {
                if (!cancelled) {
                    setCreditAccounts([]);
                    setBankAccounts([]);
                    setError(err instanceof Error ? err.message : 'Não foi possível carregar a Carteira');
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [enabled]);

    return { creditAccounts, bankAccounts, loading, error };
}
