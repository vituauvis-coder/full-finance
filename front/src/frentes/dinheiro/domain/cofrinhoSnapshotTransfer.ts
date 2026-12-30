function roundMoney(n: number): number {
    return Math.round(n * 100) / 100;
}

export type CofrinhoSnapshotAmounts = {
    principalAmount: number;
    balanceWithYield: number;
};

export type CofrinhoSnapshotTransferPlan =
    | { action: 'reassign' }
    | { action: 'merge'; principalAmount: number; balanceWithYield: number };

/** Move o snapshot do mês: reatribui a conta, ou soma se o destino já tiver saldo. */
export function planCofrinhoSnapshotTransfer(
    source: CofrinhoSnapshotAmounts,
    destination?: CofrinhoSnapshotAmounts | null
): CofrinhoSnapshotTransferPlan {
    if (!destination) return { action: 'reassign' };
    return {
        action: 'merge',
        principalAmount: roundMoney(
            (Number(source.principalAmount) || 0) + (Number(destination.principalAmount) || 0)
        ),
        balanceWithYield: roundMoney(
            (Number(source.balanceWithYield) || 0) + (Number(destination.balanceWithYield) || 0)
        )
    };
}
