import type { Movement } from '../../../lib/types/finance';
import type { CofrinhoApplication } from './cofrinhoAggregations';
import { cofrinhoAporteDisplayDescription } from './cofrinhoInflowEvents';
import type { CofrinhoLedgerRow } from './cofrinhoLedgerRows';
import { referenceMonthToYearMonth } from './cofrinhoPeriod';

export function ledgerEditReferenceYm(row: CofrinhoLedgerRow, applications: CofrinhoApplication[]): string {
    if (row.yearMonth?.match(/^\d{4}-\d{2}$/)) return row.yearMonth;
    if (row.applicationId) {
        const app = applications.find((a) => String(a.id) === String(row.applicationId));
        if (app) {
            const ym = referenceMonthToYearMonth(app.referenceMonth);
            if (ym?.match(/^\d{4}-\d{2}$/)) return ym;
        }
    }
    const fromRecord = row.recordDate?.slice(0, 7);
    return fromRecord?.match(/^\d{4}-\d{2}$/) ? fromRecord : '';
}

export function ledgerEditDescription(
    row: CofrinhoLedgerRow,
    applications: CofrinhoApplication[],
    expenses: Movement[]
): string {
    if (row.applicationId) {
        const app = applications.find((a) => String(a.id) === String(row.applicationId));
        if (app) return cofrinhoAporteDisplayDescription(app, expenses);
    }
    return row.title;
}