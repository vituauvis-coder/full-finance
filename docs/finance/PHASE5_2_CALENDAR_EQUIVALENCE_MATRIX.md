# Matriz de equivalência — Calendário 5.2 (backend)

| Superfície web | Motor / builder | Campo API v1 | Status |
|----------------|-----------------|--------------|--------|
| Grade mensal heatmap | `buildMonthDayMapTyped` | `month.days[]` | ✅ implementado |
| Vista 12 meses | `buildYearMonthMapTyped` | `year.months[]` (`view=year`) | ✅ |
| Painel dia (fluxo) | `buildDayDetailItemsTyped` (default) | `dayDetail` + `cashFlow` | ✅ |
| Saldo em conta / extrato | flags `cashSaldo` / `extrato` | `semantics` + overlay `balanceEnd` | ✅ |
| Faturas no vencimento | `buildInvoicesByDueDay` (via map) | `days[].faturas[]`, `dueKey` | ✅ |
| Entradas como renda | `filterGainsAsIncome` no mapa | totais `totalEntrada` | ✅ |
| Estorno folha | excluído do mapa; pode aparecer no detalhe extrato/saldo | testes motor | ✅ |
| Cofrinho viagem no heatmap | `movementSkipsAccountCashOut` | saída 0 no dia | ✅ |
| Previsto vs liquidado | heatmap ≠ `balanceEnd` | `semanticsDoc` + campos separados | ✅ |
| TZ civil | `America/Recife` em `meta` | paridade com `movementCivilDate` | ✅ |
| Apple `FinanceCalendarScreen` | — | remoto futuro | 🔲 pós-aprovação Apple |

Contratos homologados **inalterados:** `presentation/read-only`, `cofrinhos/read-only`.