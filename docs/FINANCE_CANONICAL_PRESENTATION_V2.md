# Contrato canônico v2 — Sprint 04.4B.5A

**Worktree:** `finance-core-read-only`  
**Branch sugerida:** `feat/finance-canonical-5a-ledgers`  
**Versão:** `meta.version = 2` (campos v1 preservados; extensões aditivas)  
**Deploy develop:** `e996da0` (04.4B.5A.1) — rollback `9a1c052`.

## 1. JSON estendido (resumo)

Blocos **inalterados** em semântica: `income.total|fixed|extra`, `outflows.summaryTotal`, `outflows.ledgerMainTotal`, `balance`, `accountBalance`, `availableCash`.

### Novos blocos

```json
{
  "meta": {
    "version": 2,
    "ledgerScope": "household_finance_data_with_web_selectors_per_surface"
  },
  "income": {
    "ledger": {
      "scope": "household_entradas_list_rules",
      "display": [ "/* gainCountsAsIncome | synthetic na lista Entradas */" ],
      "statsBasis": [ "/* gainCountsAsIncome — base de categorias e received/pending */" ]
    },
    "categories": { "slices": [ { "name", "amount", "fraction", "subcategories" } ] }
  },
  "outflows": {
    "ledgerMain": { "lines": [ "/* despesas do card principal Saídas */" ] },
    "categories": { "slices": [ "/* todas as linhas da lista Saídas no mês */" ] },
    "buckets": {
      "fixed": {
        "amount": "100.00",
        "count": 2,
        "paid": { "amount": "60.00", "count": 1 },
        "pending": { "amount": "40.00", "count": 1 },
        "partial": { "amount": "0.00", "count": 0 },
        "lines": [ "/* CanonicalExpenseLine */ ]
      }
    }
  }
}
```

### Linha de entrada (`CanonicalGainLine`)

| Campo | Origem web |
|-------|------------|
| `kind` | `gainIncome`, `split-net`, `gainEstorno`, `gain-payroll-loan` |
| `countsAsIncome` | `gainCountsAsIncome` |
| `inEntradasList` | `EntradasPage` displayRows |
| `payment.*` | `isPaid` |
| `dates.competence` | `movement.date` |
| `sharing` | N/A (ganhos; gross=amount) |

### Linha de saída (`CanonicalExpenseLine`)

| Campo | Origem web |
|-------|------------|
| `bucket` | `splitExpenseLedgerRows` |
| `amount` / `grossAmount` | `getExpenseSummaryContributionAmount` / parcela |
| `sharing` | gross ≠ net (rateio aceito) |
| `inLedgerMain` | `!expenseIsMarkedCofrinho` |
| `payment` | **`expenseRowAppearsPaid`** (+ `payment.basis`) |
| `dates.competence` | `movementCivilDayFromField` / ocorrência mensal |
| `dates.due` | vencimento no período (`dueDataAvailable`) |
| `dates.settlement` | **somente** `cashOutPaidOn` efetivo; `settlementDetail.derived` ≠ liquidação |
| `bundles[]` | `buildExpenseInvoiceBundles` por cartão (gross/net, linhas, pago agregado) |

**04.4B.5A.2:** ver `docs/SPRINT04_4B5A_2_LEDGER_CORRECTIONS.md`.

## 2. Funções reutilizadas

| Área | Módulos |
|------|---------|
| Entradas | `filterGainsInPeriod`, `gainsWithSyntheticExpectedSplits`, `gainCountsAsIncome`, `gainSummaryStats`, `gainTreemap`, `gainEstorno` |
| Saídas | `filterExpensesInPeriod`, `expenseListPaymentStatus`, `splitExpenseLedgerRows`, `expense-summary-amount`, `aggregateExpenseTotals`, **`expenseRowAppearsPaid`**, **`expense-list-period`** (datas) |
| KPIs v1 | `buildFinanceCanonicalPresentation` (inalterado nos totais homologados) |

Implementação: `financeCanonicalLedger.ts` + composição em `financeCanonicalPresentation.ts`.

## 3. Isolamento patrimonial (`ledgerScope`)

- **KPIs do dashboard / saldo em conta:** regras por seletor (household com filtros de titular onde o seletor já aplica).
- **Listas Entradas/Saídas na web:** household (`userGains` / `userExpenses` do bundle autenticado), não o recorte pessoal dos KPIs.
- **Apple 04.4B.4 `snapshotForLists`:** atalho temporário; na integração v2 usar `income.ledger` / `outflows.*.lines` e alinhar escopo por superfície (não recorte pessoal global).

## 4. Testes (31 passing — presentation + read-only)

```bash
cd .worktrees/finance-core-read-only
node --import ./platform/scripts/register-front-ts-hook.mjs --experimental-strip-types --test \
  platform/tests/motor/dinheiro/finance-canonical-presentation.test.js \
  platform/tests/back/finance-read-only.test.js
```

v2 + 5A.2: statsBasis × received+pending; estorno; paid/pending alinhado à lista Saídas; ledgerMain; rateio; recorrente por competência; cartão por vencimento; `categories.scope`.

Checks de regressão cabeçalho×lista em `buildFinanceCanonicalPresentationReferenceChecks`.

## 5. Limitações e riscos

| Item | Status |
|------|--------|
| `partial` em buckets | sempre 0 até regra explícita de fatura parcial na web |
| `dates.due` | preenchido quando vencimento no período é computável; senão `dueDataAvailable: false` |
| `categories.scope` | `household_gainCountsAsIncome_statsBasis` / `household_saidas_list_all_buckets_net` |
| Expectativas sintéticas | só se `gainsWithSyntheticExpectedSplits` materializar no período |
| Payload maior | listas completas por bucket — cache Apple por competência |
| `meta.version=2` | clientes v1 ignoram campos novos; totais v1 compatíveis |

## 6. Próximas etapas

| Etapa | Escopo |
|-------|--------|
| **04.4B.5B Apple** | DTO v2, listas/categorias/buckets remoto; remover motores Swift em cards/listas |
| **04.4C** | Extrato, calendário, gráficos (fora deste contrato) |
| **Fatura parcial** | estender `partial` com seletor web de liquidação |

## 7. Deploy e rollback (quando aprovado)

1. Merge `feat/finance-canonical-5a-ledgers` → `develop`.
2. Railway develop: publicar commit; smoke `GET /api/finance/presentation/read-only` 401/200 + `meta.version` 2.
3. Re-homologar Nov/Dez/2026 e Jan/2027 (indicadores v1 + amostra de listas).
4. **Rollback:** redeploy revisão anterior `9a1c052` (v1 only); Apple continua v1 até 5B.
5. Apple: feature flag `usesCanonicalLedgerV2` após 5B.