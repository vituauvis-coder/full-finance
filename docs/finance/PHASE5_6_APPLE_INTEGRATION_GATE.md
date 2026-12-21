# Fase 5.6 — Gate integração Apple (gráficos / saldo)

**Status:** ✅ **Liberado** para iniciar integração Apple da Fase 5.6 — saldo e fluxo read-only.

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

1. **Projeção futura em `chart-month-balance`:** ver [PHASE5_6_PROJECTION_BALANCE_AUDIT.md](./PHASE5_6_PROJECTION_BALANCE_AUDIT.md) — correção opcional pós-aprovação; homolog atual OK.
2. **Diário × mensal dez (R$ 13,89):** semântica documentada; reconcile local — [FLUX_DAILY_VS_ANNUAL_SEMANTICS.md](./FLUX_DAILY_VS_ANNUAL_SEMANTICS.md).

## Fora de escopo

- Escrita financeira, produção, Fase 5.7.
- Deploy App Store / TestFlight produção sem ciclo de homolog Apple titular.