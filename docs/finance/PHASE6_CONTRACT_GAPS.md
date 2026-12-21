# Fase 6 — Lacunas contratuais (fallback legado)

| Lacuna | Comportamento |
|--------|----------------|
| Facetas dashboard personalizadas (≠ `DEFAULT_DASHBOARD_FACETS`) | KPIs Resumo permanecem `computeDashboardMetrics` |
| Filtro por categoria no painel Resumo | Idem |
| Período «ano civil» / «todos os anos» nas listas | Listas e chips usam seletores locais |
| Datas manuais no drawer (`dateManual`) | Listas legado |
| Filtro categoria cofrinho exclusivo (Saídas) | Lista cofrinho extrato legado |
| MoM (variação mês anterior) | Sempre calculado pelo legado nos cards |
| Treemap | Continua derivado das linhas filtradas localmente |
| `throughDay` automático só no mês corrente | Meses passados/futuros = mês inteiro na API |

**H-03 (Apple piloto):** escrita apenas em movimentos `userId` = titular — documentado em `MeuMundoApple/Docs/V0_2_INCREMENTAL_WRITE_PLAN.md`; **não** altera web.