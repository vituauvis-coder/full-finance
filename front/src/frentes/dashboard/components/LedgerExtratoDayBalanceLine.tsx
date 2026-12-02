import { useMemo } from 'react';
import { formatBRL } from '../../../lib/format';
import type { FinanceData } from '../../../lib/types/finance';
import { getCashBalanceDaySnapshot } from '../domain/cashBalanceMonthHistory';

type Props = {
    data: FinanceData;
    year: number;
    monthIndex: number;
    day: number;
    currency: string;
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
    variant = 'divider'
}: Props) {
    const balanceEnd = useMemo(
        () => getCashBalanceDaySnapshot(data, year, monthIndex, day).balanceEnd,
        [data, year, monthIndex, day]
    );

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