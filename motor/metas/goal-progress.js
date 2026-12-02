/**
 * Progresso: apenas `currentAmount` no objetivo.
 * Contas vinculadas são referência — saldo da conta não entra automaticamente.
 */
export function goalSavedAmount(raw) {
    return Math.max(0, Number(raw) || 0);
}

export function goalProgressPercent(currentAmount, targetAmount) {
    const current = goalSavedAmount(currentAmount);
    const target = Number(targetAmount) || 0;
    if (target <= 0) return 0;
    return Math.min(100, (current / target) * 100);
}

export function goalRemainingAmount(currentAmount, targetAmount) {
    const current = goalSavedAmount(currentAmount);
    const target = Math.max(0, Number(targetAmount) || 0);
    return Math.max(0, target - current);
}