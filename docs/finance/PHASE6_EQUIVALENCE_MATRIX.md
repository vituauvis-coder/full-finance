# Fase 6 — Matriz de equivalência Web × `presentation/read-only`

**Atualização:** 21 dez 2026 · checkpoints 6.1–6.3 implementados (flags **off** por padrão)

| Superfície | Flag | Fonte legado | Fonte canônica (flag on) | Filtros / facetas | Status |
|------------|------|--------------|--------------------------|-------------------|--------|
| Resumo KPIs | `finance.web.presentation.resumo` / `VITE_FINANCE_WEB_PRESENTATION_RESUMO` | `computeDashboardMetrics` | `dashboardMetricsFromPresentation` | Facetas ≠ default ou categorias → **legado** | ✅ 6.1 |
| Resumo heatmap/extrato coluna | — | bundle local | — | Sem mudança nesta fase | preservado |
| Entradas lista | `finance.web.presentation.entradas` | `filterGainsInPeriod` | `income.ledger.display` + merge store | Drawer data manual / ano civil / todos anos → **legado** | ✅ 6.2 |
| Entradas chips resumo | flag + sem filtro status | `gainSummaryFromRows` | `income.total/fixed/extra` | Filtro status ativo → **legado** | ✅ 6.2 |
| Saídas lista | `finance.web.presentation.saidas` | `filterExpensesInPeriod` | buckets `outflows.*.lines` | Cofrinho-only category / períodos amplos → **legado** | ✅ 6.3 |
| Saídas chips | flag + elegível | `expenseSummaryFromRows` | `summaryTotal` + buckets | Idem | ✅ 6.3 |
| Escrita / ações | — | `/api/gains` `/api/expenses` | — | Inalterado | preservado |

**Competências validadas em teste:** Nov/2026 (`month-11`), Dez/2026 (`month-12`), Jan/2027 (`month-1`).