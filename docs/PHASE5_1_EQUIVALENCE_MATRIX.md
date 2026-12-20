# Fase 5.1 / 5.1.2 — Web × API × Apple (Cofrinhos)

Legenda: **Apple** = telas já implementadas com mock engines (`MeuMundoApple/Features/Finance/Cofrinhos/`). Integração HTTP ainda não feita (fora de escopo desta fase).

| Superfície / indicador | Web (fonte) | Motor / seletor oficial | API v2 (`presentation.*`) | Apple (tela / mock) |
|------------------------|-------------|-------------------------|---------------------------|---------------------|
| Hero — total aportado | `useCofrinhosPageModel` → `cofrinhoHeroSummary` | `computeCofrinhoLedgerNetThroughMonth` Σ até `9999-12` | `summary.totalContributed` | `CofrinhoHomeViewModel` / `CofrinhoSummaryMockEngine` |
| Hero — acumulado | idem | líquido + `buildCofrinhoMonthlyYieldEvents` all-time | `summary.totalAccumulated` | idem |
| Hero — média mensal | idem | `collectCofrinhoInflowEvents` / meses ativos | `summary.averageMonthlyContribution` | idem (deve usar escopo user) |
| Hero — rendimento | idem | yield snapshots | `summary.totalYield` | idem |
| Pool pendente | `listCofrinhoPoolPendingByMonth` | `cofrinhoPending` + FIFO apps | `pool.pendingByMonth`, `pool.pendingTotal` | Pool UI / pendências por competência |
| Lista caixinhas — líquido | cards + extrato | ledger net | `buckets[].netContributed` | `CofrinhoBucketStatsMockEngine` |
| Lista — saldo c/ rendimento | card web usa inflow bruto; **Apple** usa líquido+yield | `cofrinhoBucketYieldThroughMonth` | `buckets[].netWithYield`, `yieldThroughMonth` | `CofrinhoBucketStatsMockEngine.progress` |
| Metas / prazo / ritmo | `CofrinhoBucketCard` | `getBucketGoalForYear`, `cofrinho-goal-pace.js` | `buckets[].progress.*` | `CofrinhoBucketStatsMockEngine` |
| Contas vinculadas | reconciliação | `accountIdsForBucketReconcile` | `buckets[].linkedAccounts` | `CofrinhoDetailMockEngine` / `CofrinhoReconcileMockEngine` |
| Histórico rendimentos | yield ledger UI | `buildCofrinhoYieldLedgerRows` | `yieldHistory[]` | extrato rendimento |
| Extrato completo | `CofrinhosLedgerStatement` | `buildCofrinhoLedgerRows` + yield merge | `ledger.rows[]` | `CofrinhoLedgerMockEngine` |
| Filtros extrato | `cofrinhoLedgerFilters` | `filterCofrinhoLedgerRows` (cliente) | `ledger.defaultFilters` + filtragem local | Apple aplica nos rows |
| Gráfico alocação anual | página Cofrinhos | `buildCofrinhoAnnualChartSeries` | `annualChart` | `CofrinhoAnnualChartMockEngine` |
| Viagem — aportes / gasto C | orçamento viagem | `mergeTripFinanceView`, `tripCofrinhoTotalsFromFinance` | `trips[].financeLines`, `trips[].totals` | `CofrinhoTripLinkedSummaryMockEngine` (parcial) |
| Viagem — progresso conjunto | ficha viagem | participantes + buckets por `tripId` | **não exposto** (sem `TripRecord` no bundle) | mock completo com `TripRecord` |
| Escopo despesas | `useCofrinhosPageModel` filtro `userId` | `cofrinhoExpensesForUser` | `meta.scope` + builder | **correção necessária** no cliente (diagnóstico 5.1) |

## Motores reaproveitados (sem duplicação)

- `platform/finance-canonical/src/frentes/dinheiro/domain/*` (ledger, inflows, pending, chart, reconcile, yield)
- `@motor/dinheiro/cofrinho-goal-pace.js`, `cofrinho-monthly-yield.js`
- `@motor/viagens/trip-finance-household.js`, `trip-cofrinho-finance.js`
- `motor/dinheiro/dedupe-household-trip-expenses.js` (via merge)

## Regressão

- `finance-canonical-presentation.test.js` (v1/v2 apresentação geral) — 42 testes `test:finance-canonical`
- `finance-read-only.test.js` — 6 testes incl. cofrinhos + fingerprint