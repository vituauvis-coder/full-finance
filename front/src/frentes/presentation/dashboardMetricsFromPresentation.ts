import { formatBRL } from '../../lib/format';
import type { FinanceCanonicalPresentation } from './presentationReadTypes';
import type { DashboardMetricsDisplay } from '../dashboard/domain/dashboardMetrics';
import { parseCanonicalMoneyString } from './parseCanonicalMoney';

/**
 * KPIs do Resumo a partir do contrato homologado.
 * Rótulos: entradas/saídas/balanço household conforme meta.semantics (H-02).
 */
export function dashboardMetricsFromPresentation(
    pres: FinanceCanonicalPresentation,
    currency: string,
    legacyMom: Pick<
        DashboardMetricsDisplay,
        'incomeMom' | 'expensesMom' | 'projectionMom' | 'balanceMom'
    >
): DashboardMetricsDisplay {
    const incomeNum = parseCanonicalMoneyString(pres.income.total.amount);
    const expenseNum = parseCanonicalMoneyString(pres.outflows.summaryTotal.amount);
    const balanceNum = parseCanonicalMoneyString(pres.balance.amount);
    const projectionNum = balanceNum;

    const accountTotal = parseCanonicalMoneyString(pres.accountBalance.total.amount);
    const primary = pres.accountBalance.byAccount?.[0];

    return {
        balance: formatBRL(accountTotal, currency),
        income: formatBRL(incomeNum, currency),
        expenses: formatBRL(expenseNum, currency),
        projection: formatBRL(projectionNum, currency),
        incomeReady: true,
        expensesReady: true,
        projectionReady: true,
        incomeMom: legacyMom.incomeMom,
        expensesMom: legacyMom.expensesMom,
        projectionMom: legacyMom.projectionMom,
        balanceMom: legacyMom.balanceMom,
        balanceAccountLabel: primary?.label ?? null,
        balanceAccountHolder: null
    };
}