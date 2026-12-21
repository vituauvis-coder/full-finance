/** Célula `balanceEnd` de `GET /api/finance/flux/read-only` (v1). */
export type FluxReadBalanceEndCell = {
    amount: string | null;
    dataAvailable: boolean;
    semantics?: string;
};

/** Paridade com série do gráfico: indisponível → `null` (sem zero fictício). */
export function mapFluxReadBalanceEndToChartSeries(
    cells: FluxReadBalanceEndCell[] | undefined
): (number | null)[] {
    if (!cells?.length) return [];
    return cells.map((c) => {
        if (!c.dataAvailable || c.amount == null) return null;
        const n = Number(c.amount);
        return Number.isFinite(n) ? n : null;
    });
}