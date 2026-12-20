export const COFRINHO_DEFAULT_THROUGH = '9999-12' as const;

export function assertCofrinhoReadUserId(userId: unknown): string {
    const id = String(userId ?? '').trim();
    if (!id) {
        throw new Error('userId obrigatório para leitura Cofrinhos');
    }
    return id;
}

/** Valida YYYY-MM com mês 01–12. */
export function parseCofrinhoThroughYearMonth(raw: unknown): string {
    const ym = String(raw ?? COFRINHO_DEFAULT_THROUGH).trim();
    const m = ym.match(/^(\d{4})-(\d{2})$/);
    if (!m) {
        throw new Error('throughYearMonth inválido (YYYY-MM)');
    }
    const month = parseInt(m[2], 10);
    if (month < 1 || month > 12) {
        throw new Error('throughYearMonth inválido (mês 01–12)');
    }
    return ym;
}

export function parseCofrinhoCivilYear(raw: unknown, fallbackYear: number): number {
    if (raw == null || raw === '') return fallbackYear;
    const y = parseInt(String(raw).trim(), 10);
    if (!Number.isFinite(y) || y < 1970 || y > 2100) {
        throw new Error('chartYear/goalYear inválido');
    }
    return y;
}