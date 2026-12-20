# Fase 5.1 / 5.1.2 — Plano único de deploy e homologação

**Status:** develop `0dc742b` homologado **parcialmente**; correções em branch local — **aguardando aprovação para re-deploy**.

## Revisões develop

| Papel | SHA | Notas |
|-------|-----|-------|
| **Publicada (`origin/develop`)** | `e7f4a71` | Rendimentos TZ + viagem RO tx (pós `81645f9`) |
| Rollback imediato | `eccc385` / `0dc742b` | Homolog parcial pré-fix TZ |
| Rollback funcional | `8b4c621` | Pré-Cofrinhos (Fase 4) |
| Rollback funcional | `bf2e40b` | Pré-Fase 4 |

**Host:** https://portal-financeiro-develop.up.railway.app

---

## Pré-deploy (20 dez 2026)

| Verificação | Resultado |
|-------------|-----------|
| Diff vs `8b4c621` | Sem migrations, `.env`, credenciais, SQL de schema novo |
| `npm run build:finance-canonical` | OK (134 módulos) |
| `npm run build:front` | OK |
| `npm run test:finance-canonical` | **50/50** (incl. TZ Recife/UTC + equivalência) |
| `npm run test:finance-read-only` | **6/6** |
| FIFO pool | Pendente `0.00` / `150.00` pós-FIFO simulado; sem dupla contagem inflow |
| Bruto × líquido × yield | `grossInflowThroughMonth`, `netContributed`, `netWithYield` + testes |
| Viagem | `mergeTripFinanceView`; legado subcategoria no ledger da caixinha |

## Pré-requisitos (referência)

1. `npm run build:finance-canonical` (134 módulos; bundle sem `front/src`)
2. `npm run test:finance-canonical` e `npm run test:finance-read-only` verdes
3. Migrations: nenhuma nesta fase

## Publicação develop

```text
git push origin 0dc742b:develop
```

Produção: **não alterada**.

### Rollback develop

```text
git push origin 8b4c621:develop
```

### Smoke pós-deploy (sem sessão)

| Rota | Esperado | Observado |
|------|----------|-----------|
| `GET /api/health` | 200 | 200 `db` + `front` true |
| `GET /` | 200 | 200 |
| `GET /api/data/core/read-only` | 401 | 401 |
| `GET /api/finance/presentation/read-only?...` | 401 | 401 |
| `GET /api/finance/cofrinhos/read-only` | 401 | 401 (404 até build Railway concluir) |

## Homologação autenticada (checklist)

| # | Cenário | Como validar |
|---|---------|----------------|
| 1 | Hero web = API `summary` | Comparar hero Cofrinhos (web) com `GET .../cofrinhos/read-only` mesmo usuário |
| 2 | Escopo user | Colega household: aportes dele não entram no `summary` do utilizador |
| 3 | `throughYearMonth` | Nov/2026 vs Dez/2026: `yieldThroughMonth` e `netContributed` coerentes com extrato |
| 4 | Pool FIFO | Pool pendente + aplicação: sem dupla contagem no aportado |
| 5 | Viagem | Aporte direto, pool→caixinha viagem, gasto tipo C: `trips[].totals` = strip web |
| 6 | Extrato | Amostra de linhas `ledger.rows` = extrato web (filtro all-years) |
| 7 | Gráfico | `annualChart` vs treemap/bar web no mesmo `chartYear` |
| 8 | Presentation geral | `GET /api/finance/presentation/read-only` inalterado (regressão) |
| 9 | Somente leitura | Nenhuma escrita ao abrir Cofrinhos read-only |

Competências sugeridas (aprovadas na Fase 4): Nov/Dez 2026 + Jan/2027.

## Apple (pós-deploy API)

- Trocar mocks por fetch `presentation` v2 (fora desta etapa — sem alteração Swift aqui)
- Aplicar filtro `cofrinhoExpensesForUser` equivalente ou confiar só na API

## Limitações conhecidas (pós 5.1.2)

- Resumo **conjunto** de viagem (`CofrinhoTripLinkedSummaryMockEngine` com participantes) exige `TripRecord` / metas compartilhadas — não montado no JSON (apenas `trips[]` por `tripId` do bucket).
- Filtros de extrato (`periodKind`, conta, caixinha) são aplicados no cliente; API entrega `defaultFilters` + todas as linhas all-years.
- Hero permanece all-time; cortar hero por competência exigiria mudança de produto web (não feita).