# Fase 5.1.2 — Correções pós-homologação parcial (20 dez 2026)

**Deploy anterior homologado (parcial):** `0dc742b` develop  
**Correções locais:** aguardando aprovação — **sem novo deploy** neste checkpoint.

## Sintomas (sessão autenticada real)

| Área | Web | API `0dc742b` |
|------|-----|---------------|
| Total aportado, média, bruto caixinha, extrato (aportes/saídas) | OK | OK |
| Divergência R$ 4k (escopo household) | — | **Eliminada** |
| `summary.totalYield`, `yieldHistory`, linhas rendimento no extrato | Reconciliações visíveis | **0 / vazio** (bug) |
| `trips[].totals.aportes` | Orçamento viagem | **0** com bruto caixinha correto |
| Gasto tipo C viagem | OK | OK |

## Causa raiz 1 — datas PostgreSQL

- `cofrinho_monthly_balances.reference_month` (e afins) chegavam como **`Date`** no bundle Node.
- `buildCofrinhoMonthlyYieldEvents` usava `String(date)` → competência inválida → **zero eventos**.
- Reprodução sintética: `Date` falha; ISO `YYYY-MM-DD` OK.

### Correção

| Camada | Mudança |
|--------|---------|
| **Fronteira** | `normalizeCofrinhoBundleParts` em `back/finance-data-normalize.js` aplicado em `finalizeFinancePayload` e `finalizeFinancePayloadReadOnly` (`referenceMonth`, `targetDeadline`) via `movementCivilDate` |
| **Motores** | `cofrinho-monthly-yield.js` `yearMonthKey` + `cofrinhoPeriod.ts` `pgDateToIsoDateString` / `referenceMonthToYearMonth` |

Sem alterar fórmulas de rendimento, hero ou extrato.

## Causa raiz 2 — movimentos de viagem

- `cofrinhoTripFinanceRead` filtrava despesas só por `expense.tripId`.
- Aportes via **Pool**, `allocatedExpenseId`, vínculo legado nome/subcategoria e **supplement** oficial ficavam de fora → `totals.aportes = 0`.

### Correção

- Rota `GET /api/finance/cofrinhos/read-only` chama **`listTripFinanceMovementsReadOnly`** por `bucket.tripId` e passa `tripFinanceByTripId` ao builder.
- `buildCofrinhoTripFinanceSummaries` prioriza linhas oficiais; fallback bundle-only permanece para testes unitários.

## Testes adicionados

- `referenceMonth` **Date PG** ≡ ISO — motor + apresentação + `normalizeCofrinhoBundleParts`
- Viagem: `tripFinanceByTripId` simulando aportes pool / `ledgerKind: aporte`
- Motor: `cofrinho-monthly-yield.test.js` caso Date

## Resultado dos builds (local)

| Suite | Resultado |
|-------|-----------|
| `test:finance-canonical` | **47/47** |
| `test:finance-read-only` | **6/6** |
| `build:finance-canonical` | OK |

## Re-homologação sugerida (mesma sessão)

Repetir checklist `PHASE5_1_HOMOLOG_WEB_API.md` focando:

1. `summary.totalYield` e `summary.totalAccumulated` = web hero  
2. `yieldHistory` e linhas `isYield` em `ledger.rows`  
3. `trips[].totals.aportes` vs orçamento (≠ `linkedBucketNetWithYield`)  
4. Metas / `annualChart.monthYield` após rendimentos  
5. Nov/Dez/2026 + Jan/2027  

Sem versionar valores pessoais, cookies ou IDs.