# Fase 5.1 — Matriz de equivalência Cofrinhos

| Indicador | Fonte oficial (web) | Motor / seletor | Escopo patrimonial | Superfície web | API 5.1 |
|-----------|---------------------|-----------------|-------------------|----------------|---------|
| Total aportado | `cofrinhoHeroSummary` | `computeCofrinhoLedgerNetThroughMonth` Σ buckets | Despesas do **utilizador**; buckets do bundle | Hero Cofrinhos | `summary.totalContributed` |
| Total acumulado | idem + rendimento | líquido + `cofrinho-monthly-yield` | idem | Hero | `summary.totalAccumulated` |
| Média mensal | `averageGrossMonthlyContribution` | `collectCofrinhoInflowEvents` por mês | Aportes brutos por mês ativo | Hero | `summary.averageMonthlyContribution` |
| Rendimento | reconciliações | `buildCofrinhoMonthlyYieldEvents` | `cofrinhoMonthlyBalances` visíveis ao user | Hero / detalhe | `summary.totalYield` + `buckets[].registeredYield` |
| Pool pendente | `listCofrinhoPoolPendingByMonth` | `isCofrinhoPoolExpense` pagas | Despesas user | Fluxo pool | `pool.*` |
| Líquido caixinha | extrato / progresso | ledger net até `throughYearMonth` | user expenses + trip payload | Lista / detalhe | `buckets[].netContributed` |
| Meta / ritmo | UI + `cofrinho-goal-pace.js` | motor goal pace | — | Cards | **Fase 5.1.2** (não exposto ainda) |
| Viagem aportes / gasto C | `trip-cofrinho-finance.js` | ledger kinds | `tripId` + flags | Orçamento viagem | `trips[].totals` |
| Extrato completo | `cofrinhoLedgerRows.ts` | composição razão | user | Extrato | **Fase 5.1.2** |
| Gráfico anual | hooks página | agregação mensal | user | Alocação anual | **Fase 5.1.2** |

Contratos Apple (somente leitura futura): `CofrinhoRepository.loadSnapshot`, `TripQuerying` — sem novas regras Swift; DTO da API v1 Cofrinhos.