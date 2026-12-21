/**
 * Fase 6 — competências Nov/Dez 2026 e Jan/2027.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildFinanceCanonicalPresentation } from '../../../front/src/frentes/presentation/financeCanonicalPresentation.ts';
import { DEFAULT_DASHBOARD_FACETS } from '../../../front/src/frentes/dashboard/domain/dashboardFacetStorage.ts';
import { emptyFinanceData, checkingAccount } from '../motor/dinheiro/finance-canonical-presentation.fixtures.js';

const PERIODS = [
    { label: 'Nov/2026', period: 'month-11', civilYear: 2026, now: new Date(2026, 10, 15, 12, 0, 0, 0) },
    { label: 'Dez/2026', period: 'month-12', civilYear: 2026, now: new Date(2026, 11, 20, 12, 0, 0, 0) },
    { label: 'Jan/2027', period: 'month-1', civilYear: 2027, now: new Date(2027, 0, 15, 12, 0, 0, 0) }
];

for (const spec of PERIODS) {
    test(`phase6 presentation ${spec.label}`, () => {
        const data = emptyFinanceData({
            userAccounts: [checkingAccount('acct-1')],
            userGains: [
                {
                    id: `gain-${spec.period}`,
                    amount: 1000,
                    date: `${spec.civilYear}-${spec.period === 'month-1' ? '01' : spec.period === 'month-11' ? '11' : '12'}-10`,
                    isPaid: true,
                    accountId: 'acct-1',
                    category: 'Salário'
                }
            ],
            userExpenses: [
                {
                    id: `exp-${spec.period}`,
                    amount: 200,
                    date: `${spec.civilYear}-${spec.period === 'month-1' ? '01' : spec.period === 'month-11' ? '11' : '12'}-12`,
                    isPaid: true,
                    accountId: 'acct-1',
                    category: 'Mercado'
                }
            ]
        });
        const pres = buildFinanceCanonicalPresentation(data, {
            period: spec.period,
            civilYear: spec.civilYear,
            facets: DEFAULT_DASHBOARD_FACETS,
            now: spec.now
        });
        assert.equal(pres.meta.civilYear, spec.civilYear);
        assert.ok(pres.income.ledger.display.length >= 1);
        assert.ok(pres.outflows.summaryTotal.amount.length > 0);
    });
}