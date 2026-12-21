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
| 5 | `npm run build` (front) + `build:finance-canonical` + regressão | flux 10, read-only 10, statement 23, wallet 16, invoices 22, canonical 51, calendar 14 |

### Latência (sintético, sem PII)

`node platform/scripts/bench-flux-read.mjs` — ver [PHASE5_6_BACKEND_DELIVERY.md](./PHASE5_6_BACKEND_DELIVERY.md).

### Latência dados reais (pós-deploy, sem versionar PII)

Registrar na homolog autenticada (titular): duração `flux/read-only` year, year+`includeBalanceSeries=1`, month dez/jan — anotar ms no checklist abaixo.

## Checkpoint Git

| Papel | SHA | Notas |
|-------|-----|--------|
| **Rollback develop (pré-5.6)** | _preencher após push_ | Último develop antes deste deploy |
| **Deploy develop 5.6** | _preencher após push_ | flux read-only v1 + gates |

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

| Competência | Fluxo anual net/séries | Fluxo diário mês | `includeBalanceSeries=1` | Latência anotada |
|-------------|------------------------|------------------|--------------------------|------------------|
| Nov/2026 | | | | |
| Dez/2026 | | | | |
| Jan/2027 | | | | |
| Ano 2026 / 2027 | | | | |

Comparar dashboard `useFinancialFluxChart` (facetas padrão, sem filtro de categoria) vs payload API.

**Apple 5.6:** bloqueado até OK desta homolog.

## Rollback develop

```bash
git push origin <SHA_ROLLBACK>:develop
```