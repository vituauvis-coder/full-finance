import { useMemo, useState } from 'react';
import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { EditBalanceModal } from '../../../components/finance/EditBalanceModal';
import { ExpenseFormModal } from '../../../components/finance/ExpenseFormModal';
import { GainFormModal } from '../../../components/finance/GainFormModal';
import { useFinanceData } from '../../../app/FinanceDataProvider';
import { formatBRL } from '../../../lib/format';
import type { FinanceData, Movement } from '../../../lib/types/finance';
import { acceptedOutgoingSplits } from '../domain/splitRequestsForBalance';
import { monthIndexFromPeriod } from '../../../lib/period';
import { isFutureCivilMonth } from '../domain/walletMonthFlowSaldo';
import {
    computeDashboardWalletBuckets,
    type DashboardWalletBucketKey
} from '../domain/dashboardWalletBuckets';
import type { DashboardMetricsDisplay } from '../domain/dashboardMetrics';
import { WalletSaldoByAccountStrip } from './WalletSaldoByAccountStrip';
type Props = {
    data: FinanceData;
    period: string;
    civilYear: number;
    currency: string;
    metrics: DashboardMetricsDisplay;
    /** Oculta “Ver carteira” (página Carteira). */
    showCta?: boolean;
    className?: string;
    gainsInPeriod?: Movement[];
};

const BUCKET_META: Record<
    DashboardWalletBucketKey,
    { label: string; icon: string; tone: 'fixed' | 'invoice' | 'extra' | 'cofrinhos' }
> = {
    fixed: { label: 'Despesas fixas', icon: 'event_repeat', tone: 'fixed' },
    invoices: { label: 'Faturas', icon: 'credit_card', tone: 'invoice' },
    extra: { label: 'Despesas extras', icon: 'local_mall', tone: 'extra' },
    cofrinhos: { label: 'Cofrinhos', icon: 'savings', tone: 'cofrinhos' }
};

export function DashboardVisualWallet({
    data,
    period,
    civilYear,
    currency,
    metrics,
    showCta = true,
    className = '',
    gainsInPeriod
}: Props) {
    const { refresh } = useFinanceData();
    const [expenseModalOpen, setExpenseModalOpen] = useState(false);
    const [gainModalOpen, setGainModalOpen] = useState(false);
    const [balanceModalOpen, setBalanceModalOpen] = useState(false);
    const splits = useMemo(() => acceptedOutgoingSplits(data.expenseSplitRequests), [data.expenseSplitRequests]);
    const buckets = useMemo(
        () => computeDashboardWalletBuckets(data.userExpenses, data.userAccounts, period, civilYear, splits),
        [data.userExpenses, data.userAccounts, period, civilYear, splits]
    );
    const monthIndex = monthIndexFromPeriod(period);
    const planningMonth = monthIndex >= 0 && isFutureCivilMonth(civilYear, monthIndex);

    return (
        <section
            className={`dashboard-tri-col dashboard-tri-col--wallet${className ? ` ${className}` : ''}`}
            aria-label="Carteira visual"
        >
            <header className="dashboard-tri-col__head">
                <div className="dashboard-wallet__head-lead">
                    <h2 className="dashboard-tri-col__title">
                        <MaterialIcon name="account_balance_wallet" variant="app" opticalSize={18} aria-hidden />
                        Carteira
                    </h2>
                </div>
                <div className="dashboard-wallet__head-actions">
                    {showCta ? (
                        <>
                            <button
                                type="button"
                                className="dashboard-wallet__icon-btn dashboard-wallet__icon-btn--expense"
                                title="Registrar saída"
                                aria-label="Registrar saída"
                                onClick={() => setExpenseModalOpen(true)}
                            >
                                <MaterialIcon name="remove_circle" variant="app" opticalSize={20} aria-hidden />
                            </button>
                            <button
                                type="button"
                                className="dashboard-wallet__icon-btn dashboard-wallet__icon-btn--gain"
                                title="Registrar entrada"
                                aria-label="Registrar entrada"
                                onClick={() => setGainModalOpen(true)}
                            >
                                <MaterialIcon name="add_circle" variant="app" opticalSize={20} aria-hidden />
                            </button>
                        </>
                    ) : null}
                    <button
                        type="button"
                        className="dashboard-wallet__icon-btn dashboard-wallet__icon-btn--utility"
                        title="Editar saldo"
                        aria-label="Editar saldo"
                        onClick={() => setBalanceModalOpen(true)}
                    >
                        <MaterialIcon name="edit" variant="app" opticalSize={18} aria-hidden />
                    </button>
                </div>
            </header>

            <div className="dashboard-wallet__balance">
                <div className="dashboard-wallet__balance-top">
                    <span
                        className="dashboard-wallet__balance-label"
                        title={
                            planningMonth
                                ? 'Projeção do que vai entrar no caixa (entradas previstas, sem descontar saídas). No 1º dia do mês: confirmado + herdado.'
                                : 'Herdado (só após o mês anterior encerrar) + entradas confirmadas − saídas no caixa'
                        }
                    >
                        Saldo em conta
                        {planningMonth ? (
                            <span className="dashboard-wallet__balance-label-hint"> · projeção</span>
                        ) : null}
                    </span>
                    {metrics.balanceAccountLabel ? (
                        <span
                            className="dashboard-wallet__account-tag"
                            title={metrics.balanceAccountHolder ?? undefined}
                        >
                            {metrics.balanceAccountLabel}
                            {metrics.balanceAccountHolder ? ` · ${metrics.balanceAccountHolder}` : null}
                        </span>
                    ) : null}
                </div>
                <div className="dashboard-wallet__balance-row">
                    <span
                        className={`dashboard-wallet__balance-value${
                            planningMonth ? ' dashboard-wallet__balance-value--planning' : ''
                        }`}
                    >
                        {metrics.balance}
                    </span>
                </div>
                <WalletSaldoByAccountStrip
                    data={data}
                    period={period}
                    civilYear={civilYear}
                    currency={currency}
                    gainsInPeriod={gainsInPeriod}
                    planningMonth={planningMonth}
                />
            </div>

            <div className="dashboard-wallet__kpis">
                <CompactKpi label="Entradas" value={metrics.incomeReady ? metrics.income : '—'} tone="gain" />
                <CompactKpi label="Saídas" value={metrics.expensesReady ? metrics.expenses : '—'} tone="expense" />
                <CompactKpi
                    label="Balanço"
                    hint="Entradas − fixas e cartão"
                    value={metrics.projectionReady ? metrics.projection : '—'}
                    tone="neutral"
                />
            </div>

            <div className="dashboard-wallet__buckets" role="list" aria-label="Saídas por tipo">
                {buckets.map((b) => {
                    const meta = BUCKET_META[b.key];
                    return (
                        <div
                            key={b.key}
                            role="listitem"
                            className={`dashboard-wallet__bucket dashboard-wallet__bucket--${meta.tone}`}
                        >
                            <span
                                className={`dashboard-wallet__bucket-icon dashboard-wallet__bucket-icon--${meta.tone}`}
                                aria-hidden
                            >
                                <MaterialIcon name={meta.icon} variant="app" opticalSize={18} />
                            </span>
                            <div className="dashboard-wallet__bucket-body">
                                <span className="dashboard-wallet__bucket-label">{meta.label}</span>
                                <span className="dashboard-wallet__bucket-meta">
                                    {b.count > 0
                                        ? `${b.count} lançamento${b.count === 1 ? '' : 's'}`
                                        : 'Nenhum no mês'}
                                </span>
                            </div>
                            <span className="dashboard-wallet__bucket-amount">
                                {b.amount > 0 ? formatBRL(b.amount, currency) : '—'}
                            </span>
                        </div>
                    );
                })}
            </div>

            {showCta ? (
                <>
                    <ExpenseFormModal
                        open={expenseModalOpen}
                        editing={null}
                        accounts={data.userAccounts}
                        ownerUserId={data.userProfile?.id}
                        onClose={() => setExpenseModalOpen(false)}
                        onSaved={refresh}
                    />
                    <GainFormModal
                        open={gainModalOpen}
                        editing={null}
                        accounts={data.userAccounts}
                        onClose={() => setGainModalOpen(false)}
                        onSaved={refresh}
                    />
                </>
            ) : null}
            <EditBalanceModal
                open={balanceModalOpen}
                currency={currency}
                accountLabel={metrics.balanceAccountLabel}
                accountHolder={metrics.balanceAccountHolder}
                displayBalance={metrics.balance}
                onClose={() => setBalanceModalOpen(false)}
                onSaved={refresh}
            />
        </section>
    );
}

function CompactKpi({
    label,
    value,
    tone,
    hint
}: {
    label: string;
    value: string;
    tone: 'gain' | 'expense' | 'neutral';
    hint?: string;
}) {
    return (
        <div className={`dashboard-wallet__kpi dashboard-wallet__kpi--${tone}`} title={hint}>
            <span className="dashboard-wallet__kpi-label">{label}</span>
            <span className="dashboard-wallet__kpi-value">{value}</span>
        </div>
    );
}