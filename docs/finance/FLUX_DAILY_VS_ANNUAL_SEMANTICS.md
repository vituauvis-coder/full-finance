# Fluxo diário × agregado mensal/anual — semânticas oficiais

Relacionado à homologação parcial 5.6 (delta dez/2026 ~R$ 13,89 na conta titular).

## Superfícies

| Superfície | Motor | Eixo / competência |
|------------|-------|---------------------|
| **Gráfico anual** (barra do mês) | `buildYearFluxSeries` → `fluxBreakdownForCivilPeriod` | Total de saídas do mês civil — **competência lista Saídas** (`computeDashboardWalletBuckets`) |
| **Gráfico diário** | `buildSelectedMonthDailySeries` → `fluxDailyBreakdownInMonth` | Saídas **alocadas no dia** via `expenseRowDisplayDate` |
| **Balanço (net)** | `balancoFromFluxBreakdown` | Entradas − fixas − faturas (extras/cofrinhos fora do net) |

## Por que Σ dias ≠ total do mês pode ser legítimo

1. Uma linha entra no **filtro do mês** (`filterExpensesInPeriod` — ex. fatura no mês de vencimento).
2. A **data de exibição no gráfico** (`expenseRowDisplayDate` / label da lista) cai **fora** do mês civil → entra no total mensal, **não** na soma dos dias.

Campos por lançamento no diagnóstico (`flux-daily-month-reconcile.mjs`):

| Campo | Significado |
|-------|-------------|
| `movementDate` | Data do movimento (`movementDate`) |
| `dueDate` | Vencimento no período (`expenseListDisplayDueDate`) |
| `chartDisplayDate` | Data usada no eixo diário (`expenseRowDisplayDate`) |
| `amount` | `getExpenseSummaryContributionAmount` (rateio, parcela) |

## Diagnóstico orientado a IDs (titular, local)

**Export autenticado (não commitar):** mínimo `{ userAccounts, userExpenses, expenseSplitRequests }` compatível com `FinanceData`.

```bash
cd full-finance/.worktrees/finance-core-read-only
node --import ./platform/scripts/register-front-ts-hook.mjs \
  platform/scripts/flux-daily-month-reconcile.mjs \
  --json /caminho/local/finance-export-dez2026.json \
  --period month-12 --year 2026
```

- **Não versionar** o JSON.
- Saída: `delta`, `monthlyTotal`, `dailyTotal`, `chartOnlyInMonthly[]` com `id`, `movementDate`, `dueDate`, `chartDisplayDate`, `amount`, `rule`.

### Registro homologação reconcile (preencher localmente)

| Campo | Valor (sessão titular) |
|-------|-------------------------|
| `delta` | ex. 13.89 |
| IDs em `chartOnlyInMonthly` | anotar sem colar no git |
| Conclusão | semântica / bug motor |

**Status execução agente:** script validado em fixture sintético; **export real não disponível** no ambiente do agente — titular executa com sessão develop/local.

### Interpretação do R$ 13,89

Até rodar o export na conta real, a hipótese **mais provável** (pelo motor) é: lançamento(s) com **competência dez/2026** na lista Saífas e **display date** fora do calendário de dez — não arredondamento.

**Não** aplicar ajuste no último dia nem distribuir delta sem aprovação.

## Apresentação ao usuário (proposta)

| Situação | Proposta UI |
|----------|-------------|
| Duas semânticas mantidas | Tooltip no gráfico diário: «Dias = data de exibição; visão anual = total do mês na carteira.» |
| Erro de motor comprovado | Correção pontual em `fluxDailyBreakdownInMonth` ou alinhamento de display date — **nova homologação** |

## Indicadores homologados

Fluxo net/ganhos/saídas por bucket na API 5.6 **permanecem** até correção aprovada. Este documento **não** altera motores.