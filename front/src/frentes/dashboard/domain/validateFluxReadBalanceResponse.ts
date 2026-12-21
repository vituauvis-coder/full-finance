import {
    mapFluxReadBalanceEndToChartSeries,
    type FluxReadBalanceEndCell
} from './mapFluxReadBalanceEnd';

export const FLUX_READ_BALANCE_API_VERSION = 1;
const EXPECTED_YEAR_POINTS = 12;

export type FluxReadBalanceApiBody = {
    presentation?: {
        meta?: {
            version?: number;
            scope?: string;
            civilYear?: number;
            includeBalanceSeries?: boolean;
            semantics?: string;
        };
        series?: {
            balanceEnd?: FluxReadBalanceEndCell[];
        };
    };
};

export function assertFluxReadBalanceYearResponse(
    body: FluxReadBalanceApiBody,
    expectedCivilYear: number
): FluxReadBalanceEndCell[] {
    const pres = body?.presentation;
    if (!pres || typeof pres !== 'object') {
        throw new Error('Resposta inválida: presentation ausente');
    }
    const meta = pres.meta;
    if (!meta || typeof meta !== 'object') {
        throw new Error('Resposta inválida: meta ausente');
    }
    if (meta.version !== FLUX_READ_BALANCE_API_VERSION) {
        throw new Error(`Resposta inválida: meta.version esperado ${FLUX_READ_BALANCE_API_VERSION}`);
    }
    if (meta.scope !== 'year') {
        throw new Error('Resposta inválida: scope deve ser year');
    }
    if (meta.civilYear !== expectedCivilYear) {
        throw new Error('Resposta inválida: civilYear não confere com a solicitação');
    }
    if (meta.includeBalanceSeries !== true) {
        throw new Error('Resposta inválida: includeBalanceSeries deve estar ativo');
    }
    const cells = pres.series?.balanceEnd;
    if (!Array.isArray(cells)) {
        throw new Error('Resposta inválida: series.balanceEnd ausente');
    }
    if (cells.length !== EXPECTED_YEAR_POINTS) {
        throw new Error(`Resposta inválida: balanceEnd deve ter ${EXPECTED_YEAR_POINTS} posições`);
    }
    return cells;
}

export function parseFluxReadBalanceYearSeries(
    body: FluxReadBalanceApiBody,
    expectedCivilYear: number
): (number | null)[] {
    const cells = assertFluxReadBalanceYearResponse(body, expectedCivilYear);
    return mapFluxReadBalanceEndToChartSeries(cells);
}