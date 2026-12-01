import { useMemo } from 'react';
import {
    Dialog,
    DialogBody,
    DialogCloseButton,
    DialogHeader,
    DialogPanel,
    DialogTitle
} from '../../../components/ui/dialog/Dialog';
import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { formatBRL } from '../../../lib/format';
import type { FinanceData } from '../../../lib/types/finance';
import {
    buildCashBalanceMonthDaySections,
    cashBalanceHistoryMonthLabel,
    computeCashBalanceMonthOverview
} from '../domain/cashBalanceMonthHistory';
import { walletMonthFlowCarryPolicyLabel, walletMonthReceivesCarryFromPreviousMonth } from '../domain/walletMonthFlowSaldo';

type Props = {
    open: boolean;
    onClose: () => void;
    data: FinanceData;
    currency: string;
    accountLabel?: string | null;
    heatmapYear: number;
    heatmapMonthIndex: number;
    selectedDay: number | null;
};

export function CashBalanceOutflowHistoryModal({
    open,
    onClose,
    data,
    currency,
    accountLabel,
    heatmapYear,
    heatmapMonthIndex,
    selectedDay
}: Props) {
    const monthLabel = cashBalanceHistoryMonthLabel(heatmapYear, heatmapMonthIndex);

    const daySections = useMemo(
        () => buildCashBalanceMonthDaySections(data, heatmapYear, heatmapMonthIndex),
        [data, heatmapYear, heatmapMonthIndex]
    );

    const overview = useMemo(
        () => computeCashBalanceMonthOverview(data, heatmapYear, heatmapMonthIndex),
        [data, heatmapYear, heatmapMonthIndex]
    );

    const titleSuffix = accountLabel?.trim() ? ` · ${accountLabel.trim()}` : '';
    const focusDay = selectedDay;
    const receivesCarry = walletMonthReceivesCarryFromPreviousMonth(heatmapYear, heatmapMonthIndex);

    return (
        <Dialog open={open} onClose={onClose} id="cash-balance-outflow-history-modal">
            <DialogPanel size="lg" className="cash-balance-history-dialog">
                <DialogHeader>
                    <DialogTitle>
                        Saldo em conta — {monthLabel}
                        {titleSuffix}
                    </DialogTitle>
                    <DialogCloseButton />
                </DialogHeader>
                <DialogBody className="cash-balance-history-dialog__body">
                    <div className="cash-balance-history-dialog__hero" aria-label="Resumo do mês">
                        <div className="cash-balance-history-dialog__hero-col cash-balance-history-dialog__hero-col--in">
                            <span className="cash-balance-history-dialog__hero-label">Entradas no mês</span>
                            <strong className="cash-balance-history-dialog__hero-value">
                                {formatBRL(overview.monthIncome, currency)}
                            </strong>
                            <span className="cash-balance-history-dialog__hero-kicker">Mesma regra do chip Entradas</span>
                        </div>
                        <div className="cash-balance-history-dialog__hero-col cash-balance-history-dialog__hero-col--out">
                            <span className="cash-balance-history-dialog__hero-label">Saídas no mês</span>
                            <strong className="cash-balance-history-dialog__hero-value">
                                {formatBRL(overview.monthOut, currency)}
                            </strong>
                            <span className="cash-balance-history-dialog__hero-kicker">
                                Mês (entradas − saídas): {formatSignedBRL(overview.monthFlowSaldo, currency)}
                            </span>
                        </div>
                    </div>

                    <div
                        className="cash-balance-history-dialog__hero cash-balance-history-dialog__hero--day"
                        aria-label="Saldo em conta"
                    >
                        <span className="cash-balance-history-dialog__hero-label">
                            Saldo em conta — {monthLabel}
                        </span>
                        <strong className="cash-balance-history-dialog__hero-value cash-balance-history-dialog__hero-value--balance">
                            {formatBRL(overview.balanceAtAsOf, currency)}
                        </strong>
                        <span className="cash-balance-history-dialog__hero-meta">
                            {receivesCarry ? (
                                <>
                                    Herdado {formatBRL(overview.carryBeforeMonth, currency)} + fluxo de {monthLabel}{' '}
                                    {formatSignedBRL(overview.monthFlowSaldo, currency)}.
                                </>
                            ) : (
                                <>
                                    Neste mês o saldo não herda meses antigos — só o fluxo de {monthLabel}{' '}
                                    {formatSignedBRL(overview.monthFlowSaldo, currency)}.
                                </>
                            )}
                            <br />
                            Em cada dia: {receivesCarry ? 'herdado + ' : ''}entradas − saídas (Carteira) até a data. Lista =
                            extrato civil.
                            <br />
                            {overview.movements} lançamento{overview.movements === 1 ? '' : 's'} no extrato abaixo.
                        </span>
                    </div>

                    <p className="cash-balance-history-dialog__hint">
                        {walletMonthFlowCarryPolicyLabel()}
                        {focusDay != null
                            ? ` Destaque no dia ${focusDay} selecionado no calendário.`
                            : ' Selecione um dia no calendário para destacar a data.'}
                    </p>

                    {daySections.length === 0 ? (
                        <p className="cash-balance-history-dialog__empty">
                            Nenhum lançamento no extrato neste mês.
                        </p>
                    ) : (
                        <div
                            className="cash-balance-history-dialog__month"
                            aria-label={`Histórico de ${monthLabel}`}
                        >
                            {daySections.map((section) => (
                                <section
                                    key={section.day}
                                    className={`cash-balance-history-dialog__day-block${
                                        focusDay === section.day ? ' cash-balance-history-dialog__day-block--focus' : ''
                                    }`}
                                    aria-label={`Dia ${section.dayLabel}`}
                                >
                                    <header className="cash-balance-history-dialog__day-head">
                                        <span className="cash-balance-history-dialog__day-title">{section.dayLabel}</span>
                                        <div className="cash-balance-history-dialog__day-head-meta">
                                            <span className="cash-balance-history-dialog__day-flows">
                                                <span className="cash-balance-history-dialog__day-in">
                                                    +{formatBRL(section.totalIn, currency)}
                                                </span>
                                                <span className="cash-balance-history-dialog__day-sep" aria-hidden>
                                                    ·
                                                </span>
                                                <span className="cash-balance-history-dialog__day-out">
                                                    −{formatBRL(section.totalOut, currency)}
                                                </span>
                                            </span>
                                            <strong className="cash-balance-history-dialog__day-balance">
                                                Saldo {formatBRL(section.balanceEnd, currency)}
                                            </strong>
                                        </div>
                                    </header>
                                    <ul className="cash-balance-history-dialog__list cash-balance-history-dialog__list--day">
                                        {section.rows.map((ev) => (
                                            <HistoryRow key={`${section.day}:${ev.id}`} ev={ev} currency={currency} />
                                        ))}
                                    </ul>
                                </section>
                            ))}
                        </div>
                    )}
                </DialogBody>
            </DialogPanel>
        </Dialog>
    );
}

function formatSignedBRL(value: number, currency: string): string {
    const abs = formatBRL(Math.abs(value), currency);
    if (value > 0) return `+${abs}`;
    if (value < 0) return `−${abs}`;
    return formatBRL(0, currency);
}

function HistoryRow({
    ev,
    currency
}: {
    ev: {
        id: string;
        flow: 'in' | 'out';
        title: string;
        amount: number;
        account: string;
        status: string;
    };
    currency: string;
}) {
    const flowLabel = ev.flow === 'in' ? 'Entrada' : 'Saída';
    const icon = ev.flow === 'in' ? 'north_east' : 'south_west';
    return (
        <li
            className={`cash-balance-history-dialog__row cash-balance-history-dialog__row--day cash-balance-history-dialog__row--${ev.flow}`}
        >
            <span className={`cash-balance-history-dialog__flow-badge cash-balance-history-dialog__flow-badge--${ev.flow}`}>
                {flowLabel}
            </span>
            <span className="cash-balance-history-dialog__desc" title={ev.title}>
                <MaterialIcon
                    name={icon}
                    variant="app"
                    opticalSize={14}
                    className="cash-balance-history-dialog__flow-icon"
                    aria-hidden
                />
                <span className="cash-balance-history-dialog__desc-text">{ev.title}</span>
            </span>
            <span className="cash-balance-history-dialog__account" title={ev.account}>
                {ev.account}
            </span>
            <span className="cash-balance-history-dialog__date cash-balance-history-dialog__date--muted">
                {ev.status}
            </span>
            <span className="cash-balance-history-dialog__amount">
                {ev.flow === 'in' ? '+' : '−'}
                {formatBRL(ev.amount, currency)}
            </span>
        </li>
    );
}