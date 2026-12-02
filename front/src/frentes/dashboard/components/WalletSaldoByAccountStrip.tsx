import { useMemo } from 'react';
import { formatBRL } from '../../../lib/format';
import type { FinanceData } from '../../../lib/types/finance';
import { monthIndexFromPeriod } from '../../../lib/period';
import { computeWalletSaldoByAccount } from '../domain/walletSaldoByAccount';

type Props = {
    data: FinanceData;
    period: string;
    civilYear: number;
    currency: string;
};

export function WalletSaldoByAccountStrip({ data, period, civilYear, currency }: Props) {
    const monthIndex = monthIndexFromPeriod(period);
    const slices = useMemo(() => {
        if (monthIndex < 0) return [];
        return computeWalletSaldoByAccount(data, civilYear, monthIndex);
    }, [data, civilYear, monthIndex]);

    if (slices.length === 0) return null;

    return (
        <div className="dashboard-wallet__saldo-by-account" aria-label="Saldo por conta" role="list">
            {slices.map((s) => (
                <span key={s.accountId} className="dashboard-wallet__saldo-by-account-pill" role="listitem">
                    <span
                        className={`dashboard-wallet__saldo-by-account-value${
                            s.amount < 0 ? ' dashboard-wallet__saldo-by-account-value--out' : ''
                        }`}
                    >
                        {formatBRL(s.amount, currency)}
                    </span>
                    <span className="dashboard-wallet__saldo-by-account-name">{s.label}</span>
                </span>
            ))}
        </div>
    );
}