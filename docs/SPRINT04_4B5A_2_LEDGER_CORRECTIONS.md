# Sprint 04.4B.5A.2 — Correções ledger canônico v2

**Data:** 20 dez 2026  
**Worktree:** `finance-core-read-only`  
**Deploy:** não publicado nesta etapa.

## Causa raiz

O ledger v2 (`financeCanonicalLedger.ts`) mapeava linhas de saída com **`movement.isPaid`** e datas cruas de `movement.date`, ignorando os seletores oficiais da lista **Saídas**:

| Sintoma na homologação | Causa no código 5A | Regra web correta |
|------------------------|-------------------|-------------------|
| Fixa/recorrente aparecia «paga» com `isPaid` global | `payment.isPaid = m.isPaid !== false` | `expenseRowAppearsPaid` + `cashOutConfirmedPeriods` por competência |
| Parcela de cartão marcada paga pelo flag da compra | Idem | `isInstallmentDuePaidForCashOut` no vencimento do período |
| Assinatura com cashOut no vencimento ainda pendente | Idem | `cashOutConfirmedPeriods` no dia/mês do vencimento |
| `due` sempre null | Hardcoded | `expenseDueInListPeriod` / `expenseListDisplayDueDate` |
| Competência de recorrente = data gravada (nov) | `movement.date` slice | `recurringMonthlyOccurrenceInPeriod` no mês filtrado |

**KPIs v1** (`summaryTotal`, `ledgerMainTotal`, `balance`, etc.) já usavam motores corretos via `buildFinanceCanonicalPresentation` — **não alterados**.

## Solução

- Reutilizar **`expenseRowAppearsPaid`**, **`expenseDueInListPeriod`**, **`expenseListDisplayDueDate`**, **`recurringMonthlyOccurrenceInPeriod`**, **`parseCashOutPaidOnByPeriod`**, **`buildExpenseInvoiceBundles`**.
- Datas: `canonicalMovementDates.ts` + **`movementCivilDate`** (sem `String(date).slice`; suporta `{ seconds, nanoseconds }`, `YYYY-MM-DD`, `Date`).
- Entradas: `gainRowDisplayDate` + `movementCivilDayFromField` para competência/liquidação efetiva.
- Liquidação: `settlement` = apenas **`cashOutPaidOn` efetivo**; `settlementDetail.derived` = vencimento (não equivale a pagamento).
- Faturas: `outflows.buckets.invoices.bundles[]` agregadas por cartão (gross/net, `lineIds`, status agregado).
- Escopo categorias + checks: categorias × linhas, bundles × bucket, rateio half-up.

## Arquivos

| Arquivo | Mudança |
|---------|---------|
| `canonicalMovementDates.ts` | Normalização civil oficial |
| `financeCanonicalLedger.ts` | Datas, liquidação, bundles fatura |
| `financeCanonicalPresentation.ts` | Escopo, checks de conciliação |
| `canonical-movement-dates.test.js` | Payload `{ seconds }` |
| `finance-canonical-presentation.test.js` | +11 regressões 5A.2 |
| `docs/FINANCE_CANONICAL_PRESENTATION_V2.md` | Matriz atualizada |

## Testes

```bash
node --import ./platform/scripts/register-front-ts-hook.mjs --experimental-strip-types --test \
  platform/tests/motor/dinheiro/finance-canonical-presentation.test.js \
  platform/tests/back/finance-read-only.test.js
```

**Resultado:** **39/39 pass** (presentation + read-only + `canonical-movement-dates`). `npm run build` OK.

### Falhas conhecidas do suite completo (`npm test`)

| Teste | Relação com 5A.2 |
|-------|------------------|
| `expense-list-period.test.js` | **Nenhuma** — motor `expense-list-period.js` não modificado; falha histórica de fuso/dia civil |
| `agent-auth.test.js` | **Nenhuma** — middleware MCP/agent; sem toque em presentation |

## Retrocompatibilidade

- `meta.version` permanece **2**; campos v1 inalterados.
- Clientes ignoram `payment.basis`, `categories.scope`, `due` quando `dueDataAvailable: false`.
- `partial.dataAvailable: false` mantido (liquidação parcial **agregada** de fatura fora de escopo).

## Próximo passo

Homologação autenticada develop (após deploy autorizado) → **04.4B.5B** Apple.