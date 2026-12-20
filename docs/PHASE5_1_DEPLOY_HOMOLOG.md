# Fase 5.1 / 5.1.2 — Plano único de deploy e homologação

**Status:** deploy develop autorizado (20 dez 2026) pós-checklist pré-deploy.

## Pré-requisitos

1. `npm run build:finance-canonical` (134 módulos; bundle sem `front/src`)
2. `npm run test:finance-canonical` e `npm run test:finance-read-only` verdes
3. Migrations: nenhuma nesta fase

## Publicação develop (quando autorizado)

1. Merge/commit na branch `feat/finance-canonical-5a-ledgers` (ou PR para `develop`)
2. Deploy **somente develop**: `portal-financeiro-develop.up.railway.app` (mesmo fluxo Fase 4)
3. Rollback documentado: commit anterior homologado (`8b4c621` Fase 4) se necessário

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