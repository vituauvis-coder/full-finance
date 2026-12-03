import { useMemo } from 'react';
import { formatBRL } from '../../../lib/format';
import type { FinanceData, Movement } from '../../../lib/types/finance';
import { monthIndexFromPeriod } from '../../../lib/period';
import { computeWalletSaldoByAccount } from '../domain/walletSaldoByAccount';

type Props = {
    data: FinanceData;
    period: string;
    civilYear: number;
    currency: string;
    gainsInPeriod?: Movement[];
    planningMonth?: boolean;
};

export function WalletSaldoByAccountStrip({
    data,
    period,
    civilYear,
    currency,
    gainsInPeriod,
    planningMonth = false
}: Props) {
    const monthIndex = monthIndexFromPeriod(period);
    const slices = useMemo(() => {
        if (monthIndex < 0) return [];
        return computeWalletSaldoByAccount(data, civilYear, monthIndex, undefined, {
            gainsInPeriod
        });
    }, [data, civilYear, monthIndex, gainsInPeriod]);

    if (slices.length === 0) return null;

    return (
        <div
            className={`dashboard-wallet__saldo-by-account${
                planningMonth ? ' dashboard-wallet__saldo-by-account--planning' : ''
            }`}
            aria-label={planningMonth ? 'Saldo por conta (projeção)' : 'Saldo por conta'}
            role="list"
        >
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