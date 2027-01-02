import { movementCivilDate } from './movement-date.js';
import { parseCashOutConfirmedPeriods } from './finance-preferences.js';

function monthKeyFromCivilDate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function periodKeyMatchesCompetenceMonth(periodKey, competenceMonthKey) {
    const key = String(periodKey ?? '').trim();
    if (!key) return false;
    if (key === competenceMonthKey) return true;
    if (key.startsWith(`${competenceMonthKey}-`)) return true;
    return false;
}

/**
 * Herda confirmação de caixa do contrato sombra só quando o contrato já confirmou
 * a **mesma competência civil** da nova linha da série — nunca outro mês.
 */
export function cashOutConfirmedJsonForSeriesCompetence(shadowExpenseRows, competenceDate) {
    const d = movementCivilDate(competenceDate);
    if (Number.isNaN(d.getTime())) return null;
    const competenceMonth = monthKeyFromCivilDate(d);
    for (const row of shadowExpenseRows ?? []) {
        const confirmed = parseCashOutConfirmedPeriods(row);
        for (const key of confirmed) {
            if (periodKeyMatchesCompetenceMonth(key, competenceMonth)) {
                return JSON.stringify([competenceMonth]);
            }
        }
    }
    return null;
}