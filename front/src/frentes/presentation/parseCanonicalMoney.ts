/**
 * Contrato canônico: strings decimais com ponto (`canonicalMoneyAmount` / `toFixed(2)`).
 * Não aplicar regras de milhar BRL (remover `.` quebraria centavos).
 */

export class CanonicalMoneyParseError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'CanonicalMoneyParseError';
    }
}

/** Aceita `10.50`, `-3.25`, `100`, `100.5` (normaliza para 2 casas). Opcional prefixo `R$`. */
export function parseCanonicalMoneyString(s: string): number {
    const raw = String(s ?? '').trim();
    if (!raw) {
        throw new CanonicalMoneyParseError('Valor monetário canônico vazio');
    }
    let t = raw.replace(/\s/g, '').replace(/^R\$/i, '');
    if (!t) {
        throw new CanonicalMoneyParseError('Valor monetário canônico inválido');
    }
    // Exibição BRL com vírgula decimal (não é o contrato JSON, mas tolerado se não houver ponto de milhar ambíguo)
    if (t.includes(',') && !t.includes('.')) {
        t = t.replace(',', '.');
    }
    if (!/^-?\d+(\.\d{1,2})?$/.test(t)) {
        throw new CanonicalMoneyParseError(`Valor monetário canônico inválido: ${raw}`);
    }
    const n = Number(t);
    if (!Number.isFinite(n)) {
        throw new CanonicalMoneyParseError(`Valor monetário canônico não numérico: ${raw}`);
    }
    return Math.round(n * 100) / 100;
}

export function tryParseCanonicalMoneyString(s: string): number | null {
    try {
        return parseCanonicalMoneyString(s);
    } catch {
        return null;
    }
}