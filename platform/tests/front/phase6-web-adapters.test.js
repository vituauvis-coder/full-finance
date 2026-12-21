/**
 * Adaptadores consumidos pelas telas (map + merge), não só o builder canônico.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { emptyFinanceData, checkingAccount } from '../motor/dinheiro/finance-canonical-presentation.fixtures.js';
import {
    mapCanonicalGainLineToMovement,
    mergeGainFromStore,
    resolvePersistedGainForAction
} from '../../../front/src/frentes/presentation/mapCanonicalLinesToMovement.ts';
import { parseCanonicalMoneyString } from '../../../front/src/frentes/presentation/parseCanonicalMoney.ts';
import { movementListFiltersAffectSummary } from '../../../front/src/frentes/presentation/presentationListFilters.ts';

describe('phase6 web adapters', () => {
    it('mergeGainFromStore keeps canonical amount when store differs', () => {
        const data = emptyFinanceData({
            userAccounts: [checkingAccount('acct-1')],
            userGains: [
                {
                    id: 'g1',
                    amount: 50,
                    date: '2026-12-05',
                    isPaid: false,
                    accountId: 'acct-1',
                    category: 'Salário',
                    userId: 'u-house'
                }
            ]
        });
        const line = {
            id: 'g1',
            amount: '1234.56',
            category: 'Salário',
            description: null,
            subcategory: null,
            accountId: 'acct-1',
            dates: { competence: '2026-12-05', settlement: '2026-12-05' },
            payment: { isPaid: true },
            fixedCategory: true,
            recurringMonthly: false,
            installmentCount: null,
            relatedExpenseId: null,
            syntheticExpectedSplit: false
        };
        const merged = mergeGainFromStore(line, data);
        assert.equal(merged.amount, 1234.56);
        assert.notEqual(merged.amount, data.userGains[0].amount);
        assert.equal(merged.userId, 'u-house');
        assert.equal(merged.isPaid, true);
    });

    it('mapCanonicalGainLineToMovement parses contract money', () => {
        const mv = mapCanonicalGainLineToMovement({
            id: 'x',
            amount: '-12.34',
            category: 'Extra',
            description: null,
            subcategory: null,
            accountId: null,
            dates: { competence: '2026-12-01', settlement: null },
            payment: { isPaid: true },
            fixedCategory: false,
            recurringMonthly: false,
            installmentCount: null,
            relatedExpenseId: null,
            syntheticExpectedSplit: false
        });
        assert.equal(mv.amount, -12.34);
    });

    it('synthetic gain rows cannot resolve persisted edit target', () => {
        const data = emptyFinanceData({ userGains: [] });
        const row = {
            id: 'syn',
            amount: 10,
            __syntheticExpectedSplit: true
        };
        assert.equal(resolvePersistedGainForAction(row, data), null);
    });

    it('movementListFiltersAffectSummary when single payment status selected', () => {
        const both = new Set(['paid', 'unpaid']);
        const paidOnly = new Set(['paid']);
        assert.equal(
            movementListFiltersAffectSummary({ q: '', paymentStatus: both }),
            false
        );
        assert.equal(
            movementListFiltersAffectSummary({ q: '', paymentStatus: paidOnly }),
            true
        );
    });
});