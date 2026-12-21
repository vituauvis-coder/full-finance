/**
 * Fase 6 — competências Nov/Dez 2026 e Jan/2027.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildFinanceCanonicalPresentation } from '../../../front/src/frentes/presentation/financeCanonicalPresentation.ts';
import { DEFAULT_DASHBOARD_FACETS } from '../../../front/src/frentes/dashboard/domain/dashboardFacetStorage.ts';
import { webPeriodToPresentationApiQuery } from '../../../front/src/frentes/presentation/presentationCivilPeriod.ts';
import { emptyFinanceData, checkingAccount } from '../motor/dinheiro/finance-canonical-presentation.fixtures.js';

/** UI web month-0…11 — builder canônico recebe API month-1…12 via fronteira. */
const PERIODS = [
    { label: 'Nov/2026', webPeriod: 'month-10', civilYear: 2026, now: new Date(2026, 10, 15, 12, 0, 0, 0) },
    { label: 'Dez/2026', webPeriod: 'month-11', civilYear: 2026, now: new Date(2026, 11, 20, 12, 0, 0, 0) },
    { label: 'Jan/2027', webPeriod: 'month-0', civilYear: 2027, now: new Date(2027, 0, 15, 12, 0, 0, 0) }
];

for (const spec of PERIODS) {
    test(`phase6 presentation ${spec.label}`, () => {
        const api = webPeriodToPresentationApiQuery(spec.webPeriod, spec.civilYear, spec.now);
        assert.ok(api);
        const monthPad = String(api.civilMonth).padStart(2, '0');
        const data = emptyFinanceData({
            userAccounts: [checkingAccount('acct-1')],
            userGains: [
                {
                    id: `gain-${spec.webPeriod}`,
                    amount: 1000,
                    date: `${spec.civilYear}-${monthPad}-10`,
                    isPaid: true,
                    accountId: 'acct-1',
                    category: 'Salário'
                }
            ],
            userExpenses: [
                {
                    id: `exp-${spec.webPeriod}`,
                    amount: 200,
                    date: `${spec.civilYear}-${monthPad}-12`,
                    isPaid: true,
                    accountId: 'acct-1',
                    category: 'Mercado'
                }
            ]
        });
        const pres = buildFinanceCanonicalPresentation(data, {
            period: api.apiPeriod,
            civilYear: spec.civilYear,
            facets: DEFAULT_DASHBOARD_FACETS,
            now: spec.now
        });
        assert.equal(pres.meta.civilYear, spec.civilYear);
        assert.equal(pres.meta.period, api.apiPeriod);
        assert.equal(pres.meta.monthIndex, api.monthIndex);
        assert.ok(pres.income.ledger.display.length >= 1);
        assert.ok(pres.outflows.summaryTotal.amount.length > 0);
    });
}