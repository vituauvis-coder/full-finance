# Fase 5.5 — Matriz de equivalência (Extrato)

**Legenda:** ✅ web referência · 🔲 API/Apple pendente 5.5 · ⚠️ parcial · ✅₂ homologado fase anterior

| # | Regra | Web (`DashboardMonthLedger` + motores) | `calendar/read-only` hoje | Alvo API 5.5 | Apple (Figma / alvo) |
|---|--------|----------------------------------------|---------------------------|--------------|----------------------|
| E1 | Competência civil `month-N` / ano | `year`, `monthIndex`, `period` | ✅₂ `meta`, `throughDay` | `ledgerScope` + period | `FinancePeriod` |
| E2 | Extrato diário | `scope=day` + `selectedDay` | ✅₂ `detailDay` + `semantics=extrato` | `ledgerScope=day` | Calendário → dia |
| E3 | Extrato mensal | `buildMonthLedgerItems` | ✅ local `includeLedger=1` | `ledgerScope=month` | **FinanceStatementScreen** |
| E4 | Histórico ano civil | `buildYearLedgerItems` | ✅₂ `view=year` map only | `ledgerScope=year` | Toolbar ano |
| E5 | Agrupamento cronológico | por `day`, sort extrato | ❌ lista | `dayGroups[]` ou flat + `day` | List sections |
| E6 | Saldo acumulado / dia | `LedgerExtratoDayBalanceLine`, carry | ⚠️ `cumulativeNetFlow` heatmap only | `carry` + `dayBalance` | Figma saldo linha |
| E7 | Entradas fixas | `ledgerItemVisual` bucket | flags em item | `tag` / `kind` | Ícone/chip |
| E8 | Entradas extras | idem | idem | idem | idem |
| E9 | Despesas fixas / recorrentes | idem | idem | idem | idem |
| E10 | Despesas extras | idem | idem | idem | idem |
| E11 | Fatura consolidada (dia venc.) | heatmap `faturas[]` | ✅₂ month map | já em calendar | Marker fatura |
| E12 | Detalhe compras / parcelas | modais + Saídas | `invoices/read-only` ✅₂ | link `purchaseId` | 03.4 ✅₂ |
| E13 | Parcelas N× | `buildDayDetail` + lista | dayDetail | ledger lines | Cronograma |
| E14 | Assinatura cartão | categoria + due | dayDetail | idem | Chip assinatura |
| E15 | Estorno empréstimo folha | `isPayrollLoanEstornoGain` | `estornoExpectativa` flag | expor flag | Não como renda |
| E16 | Reembolso / estorno despesa | ganhos filtrados | `filterGainsAsIncome` | idem | idem |
| E17 | Rateio aceito (líquido) | `applySplitNet` no extrato | extrato semantics | amounts líquidos | Valor líquido |
| E18 | Rateio pendente | `rateioPendente`, enrichment | flags dayDetail | `rateioPendente` | Ícone mão |
| E19 | Rateio recebido (entrada) | synthetic expected split | calendarWalletGains | documentar | Entrada esperada |
| E20 | Aportes cofrinho | linhas cofrinho | cofrinhos API ✅₂ | referência cofrinho | Extrato cofrinho |
| E21 | Pool / gasto paidFromCofrinho | `paidFromCofrinho` | flag item | flag | Sem 2ª saída caixa |
| E22 | Viagem (cofrinho) | `includeCofrinhoOutflows` | extrato only | extrato semantics | TD-11 viagem |
| E23 | Pagamento fatura (débito CC) | `cardInvoicePayment` | cashSaldo / extrato | flag | Débito conta |
| E24 | Previsto vs liquidado | pending + heatmap vs cashSaldo | 3 semantics ✅₂ | manter 3 modos | Segmented control |
| E25 | Household | bundle RO escopo | ✅₂ | mesmo loader | TD-06 listas Home |
| E26 | Busca / filtros bucket | UI local | N/A API | opcional query futura | UI preservada |
| E27 | Navegação detalhe | IDs em enrichment | bare ids | `movementId`, `kind` | Push detalhe |
| E28 | Sem dupla contagem | motores cash-heatmap | testes ✅₂ | regressão ledger | Adaptador fino |

## Superfícies homologadas que **não** regridem

| Fase | Contrato | Relação ao extrato |
|------|----------|-------------------|
| 5.4 | `invoices/read-only` v2 | Drill-down fatura; não duplicar linhas de compra no ledger se já agregadas no dia |
| 5.3 | `wallet/read-only` | Saldos KPI ≠ lista extrato |
| 5.2 | `calendar/read-only` v1 | Base para extensão 5.5 |
| 5.1 | `cofrinhos/read-only` | Sub-extrato cofrinho |

## Riscos de regressão (testes obrigatórios na implementação)

1. Soma `ledger` líquido mês ≈ facetas presentation (tolerância documentada 5.4).
2. `cashSaldo.balanceEnd` último dia ≡ wallet read-only (5.3).
3. Mesmo dia: `dayDetail` (sem ledger) ≡ slice de `ledger` filtrado (`ledgerScope=day`).
4. Fatura paga: linha débito única (card cash-out extrato).
5. Estorno folha: uma linha, não duplicar em entrada «normal».