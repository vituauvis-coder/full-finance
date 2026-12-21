# Dívida técnica — `GET /api/dashboard/balance`

**Status:** legado ativo · **não** usado pela série de saldo do gráfico após 5.6 Opção C.

## Comportamento atual

| Esperado pelo contrato | Implementado |
|------------------------|--------------|
| Saldo ao fim de `[from, to]` | Sempre saldo **ao vivo** (`getCurrentBalance` / `computed_live`) |
| Parâmetros `from`, `to` | **Ignorados** em `back/balance-ledger.js` |

## Consumidores mapeados

| Consumidor | Caminho | Uso |
|------------|---------|-----|
| ~~Gráfico fluxo (saldo anual)~~ | ~~`yearBalanceSeries.ts`~~ | **Migrado** → `fluxBalanceSeriesCache.ts` → `/api/finance/flux/read-only` |
| Perfil | `front/src/frentes/perfil/domain/profileBalance.ts` | Saldo em intervalo |
| API wrapper | `front/src/frentes/dinheiro/api/finance.ts` | Export direto |
| Legacy web | `legacy-web/js/services/firestore.js` | `fetchDashboardPeriodBalance` |
| Reexport | `front/lib/periodBalance.ts`, `dashboard/api/dashboardBalance.ts` | HTTP |

**Fora de escopo 5.6:** card KPI «Saldo em conta» no dashboard (`dashboardMetrics` / `computeWalletSaldoThroughCivilDay` + dados locais) — **não** usa esta rota.

## Direção futura (após aprovação)

1. Corrigir rota com motor wallet canônico em `to`, **ou**
2. Redirecionar consumidores restantes para read-only / cálculo local e deprecar a rota.

Não replicar o comportamento “vivo” no Apple.