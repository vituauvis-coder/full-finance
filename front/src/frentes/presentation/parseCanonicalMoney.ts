export function parseCanonicalMoneyString(s: string): number {
    const cleaned = String(s ?? '')
        .replace(/\s/g, '')
        .replace(/R\$\s?/i, '')
        .replace(/\./g, '')
        .replace(',', '.');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
}