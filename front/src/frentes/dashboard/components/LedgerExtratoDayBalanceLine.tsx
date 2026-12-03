import { useMemo } from 'react';
import { formatBRL } from '../../../lib/format';
import type { FinanceData, Movement } from '../../../lib/types/finance';
import { isFutureCivilMonth } from '../domain/walletMonthFlowSaldo';
import { computeWalletSaldoThroughCivilDay } from '../domain/walletSaldoByAccount';
import { getCashBalanceDaySnapshot } from '../domain/cashBalanceMonthHistory';

type Props = {
    data: FinanceData;
    year: number;
    monthIndex: number;
    day: number;
    currency: string;
    gainsInPeriod?: Movement[];
    /** Linha separadora acima do bloco do dia (não no primeiro dia visível). */
    withRule?: boolean;
    variant?: 'divider' | 'hint';
};

/** Saldo em conta ao fim do dia — só texto discreto, sem cards nem chips. */
export function LedgerExtratoDayBalanceLine({
    data,
    year,
    monthIndex,
    day,
    currency,
    withRule = false,
    variant = 'divider',
    gainsInPeriod
}: Props) {
    const balanceEnd = useMemo(() => {
        const now = new Date();
        if (isFutureCivilMonth(year, monthIndex, now)) {
            return computeWalletSaldoThroughCivilDay(data, year, monthIndex, day, {
                gainsInPeriod,
                now
            });
        }
        return getCashBalanceDaySnapshot(data, year, monthIndex, day).balanceEnd;
    }, [data, year, monthIndex, day, gainsInPeriod]);

    const amount = formatBRL(balanceEnd, currency);
    const line = (
        <>
            <span className="dashboard-ledger-day-balance__day">Dia {day}</span>
            <span className="dashboard-ledger-day-balance__rule" aria-hidden />
            <span className="dashboard-ledger-day-balance__saldo" title="Saldo em conta acumulado no mês até este dia">
                Saldo {amount}
            </span>
        </>
    );

    if (variant === 'hint') {
        return (
            <div className="dashboard-ledger-day-balance dashboard-ledger-day-balance--hint" aria-live="polite">
                {line}
            </div>
        );
    }

    return (
        <li
            className={`dashboard-ledger-day-balance dashboard-ledger-day-balance--divider${
                withRule ? ' dashboard-ledger-day-balance--rule' : ''
            }`}
            aria-label={`Dia ${day}: saldo em conta ${amount} no mês`}
        >
            {line}
        </li>
    );
}