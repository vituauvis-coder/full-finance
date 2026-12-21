# Fase 5.6 — Deploy develop + homologação Web × API

**Ambiente:** `https://portal-financeiro-develop.up.railway.app` (branch `develop`)  
**Escopo:** `GET /api/finance/flux/read-only` v1 — **sem** Apple, escrita, produção, 5.7.

## Gates pré-deploy (20 dez 2026)

| # | Gate | Resultado |
|---|------|-----------|
| 1 | `throughDay` omitido = mês civil inteiro (paridade web); explícito recorta | Testes motor + rota HTTP |
| 2 | Facetas `DEFAULT_DASHBOARD_FACETS` + `meta.webParity`; filtros custom fora v1 | `meta.webParity` + doc `semanticsDoc.filters` |
| 3 | Validação query na rota (`buildFluxReadParamsFromQuery`) | 400 em scope/period/year/throughDay/includeBalanceSeries inválidos |
| 4 | `balanceEnd` ≡ `fetchYearChartBalanceSeries` + callback wallet (passado/corrente/futuro) | Teste motor dedicado |
| 5 | `npm run build` (front) + `build:finance-canonical` + regressão | flux **19**, read-only 10, statement 23, calendar 14, … |
| 6 | Opção C web — cache geração, refresh, contrato 12×, ownerKey | `flux-balance-series.test.js` (19 testes flux suite) |

### Latência (sintético, sem PII)

`node platform/scripts/bench-flux-read.mjs` — ver [PHASE5_6_BACKEND_DELIVERY.md](./PHASE5_6_BACKEND_DELIVERY.md).

### Latência dados reais (pós-deploy, sem versionar PII)

Registrar na homolog autenticada (titular): duração `flux/read-only` year, year+`includeBalanceSeries=1`, month dez/jan — anotar ms no checklist abaixo.

## Checkpoint Git

| Papel | SHA | Notas |
|-------|-----|--------|
| **Rollback develop (pré-5.6)** | `05eeaaa` | Extrato 5.5 (sem rota flux) |
| **Rollback imediato (pré Opção C)** | **`d112bf1`** | API flux + timing; sem web Opção C |
| **Deploy develop 5.6 (Opção C)** | `f80d527` / `5849554` | Web saldo via `includeBalanceSeries=1` |
| **Rollback imediato (pré projeção saldo)** | **`f80d527`** | Antes de `gainsForChartBalanceProjection` |
| **Deploy develop 5.6 projeção saldo** | **`f097448`** | `gainsForChartBalanceProjection` + testes 28 flux |

## Smoke pós-deploy (sem sessão)

```bash
BASE=https://portal-financeiro-develop.up.railway.app

curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/health"
curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/finance/flux/read-only"
curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/finance/calendar/read-only"
curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/finance/presentation/read-only"
curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/finance/wallet/read-only"
curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/finance/invoices/read-only"
# → 401 em todas as rotas financeiras sem cookie
```

## Homolog Web × API (autenticada — titular)

**Parcial (20 dez 2026):** [PHASE5_6_HOMOLOG_PARTIAL.md](./PHASE5_6_HOMOLOG_PARTIAL.md) · Diagnóstico saldo: [PHASE5_6_SALDO_FLUX_DIAGNOSIS.md](./PHASE5_6_SALDO_FLUX_DIAGNOSIS.md)

| Competência | Fluxo anual net/séries | Fluxo diário mês | `includeBalanceSeries=1` | Latência anotada |
|-------------|------------------------|------------------|--------------------------|------------------|
| Nov/2026 | OK (amostra) | OK | Divergente | titular |
| Dez/2026 | OK | OK | Divergente | titular |
| Jan/2027 | OK | OK | Divergente | titular |

Comparar dashboard `useFinancialFluxChart` (facetas padrão, sem filtro de categoria) vs payload API.

**Apple 5.6:** bloqueado até re-homolog `balanceEnd` Jan/Jun/Dez 2027 pós-projeção ([gate](./PHASE5_6_APPLE_INTEGRATION_GATE.md)).

**R$ 13,89 diário × mensal:** pendência homolog integrada **5.8** — só `flux-daily-month-reconcile.mjs`, sem patch no gráfico diário.

## Rollback develop

```bash
# Só API 5.6 sem web Opção C
git push origin d112bf1:develop

# Pré flux read-only
git push origin 05eeaaa:develop
```

## Logs pós-deploy (latência)

Filtrar Railway: `flux-read-only-timing` — `bundleDbMs`, `presentationMs`, `motor.fluxSeriesMs`, `motor.balanceSeriesMs`, `serializeMs`, `payloadBytes`.