/** Valor monetário JSON com 2 casas — mesma aritmética de exibição BRL (half-up em centavos). */
export function roundMoneyHalfUp(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.round(value * 100) / 100;
}

export function canonicalMoneyAmount(value: number): string {
    return roundMoneyHalfUp(value).toFixed(2);
}

export type CanonicalMoneyField = {
    /** Valor em unidade major (ex. reais), string com 2 decimais. */
    amount: string;
};

export function toCanonicalMoney(value: number): CanonicalMoneyField {
    return { amount: canonicalMoneyAmount(value) };
}