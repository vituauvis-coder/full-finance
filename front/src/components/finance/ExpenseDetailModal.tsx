import { useMemo } from 'react';
import type { Account, ExpenseSplitRequest, Movement, UserProfile } from '../../lib/types/finance';
import { formatBRL } from '../../lib/format';
import { DialogFrame } from '../ui/dialog';
import { MovementsTable } from './MovementsTable';
import { expenseListDisplayAmount } from '../../lib/filterExpensesInPeriod';
import type { InstallmentListPeriod } from '../../frentes/dinheiro/domain/expenseInstallmentLabel';
import type { ExpenseSortKey, SortDir } from '../../hooks/useMovementSort';
import { isLoanExpense } from '../../lib/loanExpense';
import { isCreditCardType } from '../../lib/accounts';
import { getInstallmentState } from '@motor/dinheiro/credit-installments.js';
import { expenseHasRecurrenceGroup } from '@motor/dinheiro/expense-recurrence-siblings.js';
import { resolveExpenseMovementAccount } from '../../lib/expenseMovementAccount';
import {
    expandExpenseDetailTableRows,
    expenseInstallmentRowDisplayDate,
    isExpenseInstallmentTableRow
} from '../../frentes/dinheiro/domain/expenseInstallmentTableRows';
import {
    detectFullSplitSmallerThanInstallment,
    proportionalNetPerMonthAfterSmallFullSplit
} from '../../frentes/dinheiro/domain/expenseSplitUi';

type Props = {
    open: boolean;
    expense: Movement | null;
    currency: string;
    accountById: Map<string, Account>;
    expenseAccounts: Account[];
    allExpenses: Movement[];
    acceptedSplits: ExpenseSplitRequest[];
    userProfile?: UserProfile | null;
    listPeriod: InstallmentListPeriod;
    expenseDisplayDate: (m: Movement) => Date;
    accountLabel: (accountId?: string) => string;
    statusLabel: (m: Movement) => string;
    sortKey: ExpenseSortKey;
    sortDir: SortDir;
    onSort: (key: ExpenseSortKey) => void;
    onToggleStatus?: (m: Movement) => void;
    statusToggleBusy?: (id: string) => boolean;
    onSplit?: (m: Movement) => void;
    onEdit?: (m: Movement) => void;
    onDelete?: (m: Movement) => void;
    onClose: () => void;
};

export function ExpenseDetailModal({
    open,
    expense,
    currency,
    accountById,
    expenseAccounts,
    allExpenses,
    acceptedSplits,
    userProfile,
    listPeriod,
    expenseDisplayDate,
    accountLabel,
    statusLabel,
    sortKey,
    sortDir,
    onSort,
    onToggleStatus,
    statusToggleBusy,
    onSplit,
    onEdit,
    onDelete,
    onClose
}: Props) {
    const title = useMemo(() => {
        if (!expense) return 'Detalhe da saída';
        const d = expense.description?.trim();
        if (d) return d;
        const cat = expense.category?.trim();
        if (cat) return cat;
        return 'Detalhe da saída';
    }, [expense]);

    const movementAccount = useMemo(() => {
        if (!expense) return undefined;
        return resolveExpenseMovementAccount(expense, expenseAccounts);
    }, [expense, expenseAccounts]);

    const lineTotal = useMemo(() => {
        if (!expense) return 0;
        return expenseListDisplayAmount(expense, movementAccount);
    }, [expense, movementAccount]);

    const splitMisconfigHint = useMemo(() => {
        if (!expense) return null;
        return detectFullSplitSmallerThanInstallment(expense, acceptedSplits);
    }, [expense, acceptedSplits]);

    const rows = useMemo(() => {
        if (!expense) return [];
        return expandExpenseDetailTableRows(
            expense,
            movementAccount,
            userProfile ?? null,
            new Date(),
            allExpenses
        );
    }, [expense, movementAccount, userProfile, allExpenses]);

    const subtitleMeta = useMemo(() => {
        if (!expense) return '';
        const nField = Math.max(1, parseInt(String(expense.installmentCount ?? '1'), 10) || 1);
        const rowCount = rows.length;
        const seriesGroup = expenseHasRecurrenceGroup(expense);
        if (!seriesGroup && nField < 2 && rowCount < 2) return ' · 1 lançamento';

        let paidCount = 0;
        let total = seriesGroup || rowCount >= 2 ? rowCount : nField >= 2 ? nField : rowCount;
        if (rowCount >= 2 && rows.every((r) => isExpenseInstallmentTableRow(r))) {
            total = rowCount;
            for (const r of rows) {
                if ((r as { __instParcelPaid?: boolean }).__instParcelPaid) paidCount += 1;
            }
        } else if (nField >= 2) {
            const st = getInstallmentState(expense, movementAccount, new Date(), userProfile ?? null);
            paidCount = st.paidCount ?? 0;
            total = st.total ?? nField;
        }
        const remaining = Math.max(0, total - paidCount);
        const loan = isLoanExpense(expense);
        const kind =
            seriesGroup || (rowCount >= 2 && nField < 2)
                ? 'série mensal'
                : loan && (!movementAccount || !isCreditCardType(movementAccount.type))
                  ? 'empréstimo'
                  : movementAccount && isCreditCardType(movementAccount.type)
                    ? 'cartão'
                    : 'parcelado';
        const unit = seriesGroup ? 'cobranças' : 'mensalidades';
        return ` · ${kind} · ${total} ${unit} · ${paidCount} pagas · ${remaining} restantes`;
    }, [expense, movementAccount, userProfile, rows]);

    const detailDisplayDate = useMemo(
        () => (m: Movement) => {
            if (isExpenseInstallmentTableRow(m)) return expenseInstallmentRowDisplayDate(m);
            return expenseDisplayDate(m);
        },
        [expenseDisplayDate]
    );

    const detailStatusLabel = useMemo(
        () => (m: Movement) => {
            const inst = m as { __instParcelPaid?: boolean };
            if (isExpenseInstallmentTableRow(m)) {
                return inst.__instParcelPaid ? 'Pago' : 'Pendente';
            }
            return statusLabel(m);
        },
        [statusLabel]
    );

    const wrapAction =
        (fn?: (m: Movement) => void) =>
        (_m: Movement) => {
            if (!expense) return;
            fn?.(expense);
            onClose();
        };

    const wrapSplit =
        (fn?: (m: Movement) => void) =>
        (m: Movement) => {
            if (!expense) return;
            fn?.(m);
            onClose();
        };

    return (
        <DialogFrame
            open={open}
            title={title}
            onClose={onClose}
            id="expense-detail-modal"
            size="lg"
            panelClassName="expense-lines-detail-modal expense-invoice-detail-modal ui-dialog__panel--invoice-wide"
        >
            {expense ? (
                <div className="expense-lines-detail expense-invoice-detail movements-page--modern">
                    <p className="expense-invoice-detail__total">
                        Valor: <strong>{formatBRL(lineTotal, currency)}</strong>
                        <span className="expense-invoice-detail__count">{subtitleMeta}</span>
                    </p>
                    {splitMisconfigHint ? (
                        <p className="expense-invoice-detail__split-hint" role="note">
                            Rateio com o Vitú de{' '}
                            <strong>{formatBRL(splitMisconfigHint.splitAmount, currency)}</strong> por
                            mês (aceito; não altera a conta dele). Sua parte na tabela:{' '}
                            <strong>
                                {formatBRL(
                                    proportionalNetPerMonthAfterSmallFullSplit(splitMisconfigHint),
                                    currency
                                )}
                            </strong>
                            . Para outras pessoas ou meses extras, use Dividir →{' '}
                            <strong>Parcela específica</strong>.
                        </p>
                    ) : null}
                    <div className="page-content--dashboard-modern expense-invoice-detail__table-shell">
                        <MovementsTable
                            idPrefix="expenses"
                            tableId="expense-detail-view-table"
                            rows={rows}
                            currency={currency}
                            expenseAccounts={expenseAccounts}
                            allExpenses={allExpenses}
                            acceptedSplits={acceptedSplits}
                            userProfile={userProfile}
                            listPeriod={null}
                            expenseDisplayDate={detailDisplayDate}
                            accountLabel={accountLabel}
                            statusLabel={detailStatusLabel}
                            onToggleStatus={onToggleStatus}
                            statusToggleBusy={statusToggleBusy}
                            onSplit={wrapSplit(onSplit)}
                            onEdit={wrapAction(onEdit)}
                            onDelete={wrapAction(onDelete)}
                            sortKey={sortKey}
                            sortDir={sortDir}
                            onSort={onSort}
                            emptyMessage="Nenhum dado."
                        />
                    </div>
                </div>
            ) : null}
        </DialogFrame>
    );
}