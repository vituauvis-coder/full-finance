# Fase 5.6 — Web: saldo do gráfico via API (Opção C)

**Status:** implementado localmente — **sem deploy** até aprovação titular.

## Fonte única

`GET /api/finance/flux/read-only?scope=year&civilYear=YYYY&includeBalanceSeries=1`

- Mapeamento: `mapFluxReadBalanceEndToChartSeries` (`front/.../mapFluxReadBalanceEnd.ts`)
- Carga: `loadFluxChartBalanceSeries` (`fluxBalanceSeriesCache.ts`)
- Hook: `useFinancialFluxChart` — assíncrono, **não bloqueia** `baseSeries`

## Comportamento

| Requisito | Implementação |
|-----------|----------------|
| Só quando saldo habilitado | `useEffect` quando `showSaldoTotal && chartType === 'year'` |
| Gráfico principal | `baseSeries` local (inalterado) |
| Cache usuário + ano | `fluxBalanceSeriesCacheCore` chave `userId:civilYear` + **geração** |
| Anti repovoamento | `writeFluxBalanceSeriesCache(..., atGeneration)`; request com `requestGeneration` |
| Invalidação | `finance:data-changed`, **`FinanceDataProvider.refresh()`** |
| Série na tela | `balanceOwnerKey` deve coincidir com usuário/ano ativos |
| Contrato API | `validateFluxReadBalanceResponse` — 12 posições, v1, year, ano |
| Erro | `balanceError`, `balanceData` vazio — **sem** zero fictício, **sem** `/api/dashboard/balance` |
| Retry | Botão saldo com erro → `retryBalanceSeries` (bypass cache) |
| Card KPI saldo | **Não alterado** |

## Backend — timing

Log `flux-read-only-timing` (non-prod ou `FINANCE_FLUX_TIMING=1`):

- `bundleDbMs`, `presentationMs`, `motor.fluxSeriesMs`, `motor.balanceSeriesMs`, `serializeMs`, `payloadBytes`

`meta.perf` na apresentação espelha `fluxSeriesMs` / `balanceSeriesMs`.

## Testes

- `npm run test:finance-flux` (+ map/cache/reconcile)
- Regressão: `test:finance-read-only`, statement, calendar, wallet, invoices, canonical
- `npm run build` (front)

## Apple

Usar a **mesma rota** quando integração for autorizada — não duplicar regra no cliente.

## Dívida

[DASHBOARD_BALANCE_API_TECH_DEBT.md](./DASHBOARD_BALANCE_API_TECH_DEBT.md)