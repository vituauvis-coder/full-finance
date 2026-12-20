# Implementado — `GET /api/finance/calendar/read-only` (v1)

**Worktree:** `feat/finance-canonical-5a-ledgers`  
**Builder:** `platform/finance-canonical/src/frentes/calendar/financeCalendarReadPresentation.ts`  
**Motores:** `buildMonthDayMapTyped`, `buildYearMonthMapTyped`, `buildDayDetailItemsTyped`, `getCashBalanceDaySnapshot`

## Query

| Parâmetro | Descrição |
|-----------|-----------|
| `period` | `month-1` … `month-12`, `civil-year` ou `year` |
| `civilYear` | Ano civil (obrigatório) |
| `throughDay` | Corte do mês (default: hoje no mês corrente; senão último dia) |
| `view` | `month` (default) \| `year` |
| `detailDay` | 1–31 — inclui `dayDetail` quando presente |
| `semantics` | `cashFlow` (default) \| `cashSaldo` \| `extrato` |

## Semânticas (não confundir previsto × liquidado)

- **cashFlow** — heatmap oficial (`filterGainsAsIncome` + saídas na data civil + faturas no vencimento). Campos `netFlow` / `cumulativeNetFlow` até `throughDay`.
- **cashSaldo** — mesmo mapa + overlay `balanceEnd`, `totalInSettled`, `totalOutSettled` por dia (`getCashBalanceDaySnapshot`). Detalhe com `cashSaldo: true`.
- **extrato** — detalhe com `extrato: true` (cofrinho viagem, rateio líquido). Mapa mensal permanece heatmap cashFlow.

`meta.timeZone`: `America/Recife` (documentação de competência civil alinhada ao restante do financeiro).

## Resposta

`{ presentation, readOnlyMeta }` — valores monetários em string `0.00`; `readOnlyMeta.readOnly === true`.

Transação HTTP: `withReadOnlyTransaction` + `buildFinanceDataPayloadReadOnlyInContext` (mesmo escopo household que presentation/cofrinhos).

## Homologação local

```bash
npm run build:finance-canonical
node --test platform/tests/motor/dinheiro/finance-calendar-read-presentation.test.js
node --test platform/tests/back/finance-read-only.test.js
```

**Deploy develop:** `fa36378` (20 dez 2026) — ver `PHASE5_2_DEPLOY_HOMOLOG.md`.  
**Apple:** aguarda homolog autenticada (ver `PHASE5_2_HOMOLOG_WEB_API.md`).