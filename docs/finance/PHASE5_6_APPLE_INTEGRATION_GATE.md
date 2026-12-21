# Fase 5.6 — Gate integração Apple (gráficos / saldo)

**Status:** ⏸ **Pausado** até re-homologação da série `balanceEnd` futura 2027 pós-`gainsForChartBalanceProjection` (deploy develop).

**Pré-requisitos atendidos**

| Requisito | Estado |
|-----------|--------|
| Homologação saldo Web × API 5/5 | ✅ [PHASE5_6_HOMOLOG_SALDO_FINAL.md](./PHASE5_6_HOMOLOG_SALDO_FINAL.md) |
| Fluxo homologado preservado | ✅ |
| Opção C web em develop | ✅ `f80d527` |
| API `GET /api/finance/flux/read-only` v1 | ✅ |

## Contrato Apple (somente leitura)

| Uso | Chamada |
|-----|---------|
| Barras / net / séries | `scope=year` \| `month`, facetas padrão espelhadas em `meta.webParity` |
| Saldo anual opcional | `includeBalanceSeries=1`, `scope=year`, mapear `series.balanceEnd` |

**Não usar:** `/api/dashboard/balance` para gráfico.

## Ressalvas conhecidas (não bloqueiam integração)

1. **`gainsForChartBalanceProjection`:** implementado — re-homolog Jan/Jun/Dez 2027 `balanceEnd` no develop antes de Swift.
2. **Diário × mensal dez (R$ 13,89):** pendência **homolog integrada 5.8**; script `platform/scripts/flux-daily-month-reconcile.mjs` — sem compensação no gráfico diário.

## Fora de escopo

- Escrita financeira, produção, Fase 5.7.
- Deploy App Store / TestFlight produção sem ciclo de homolog Apple titular.