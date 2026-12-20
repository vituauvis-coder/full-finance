# Fase 5.4 — Matriz Web × API × Apple

| # | Regra | Web (Saídas / Carteira) | API v2 presentation | API `invoices/read-only` v1 | Apple (alvo pós-aprovação) |
|---|--------|-------------------------|---------------------|----------------------------|---------------------------|
| R1 | Competência civil do mês | Lista Saídas `month-N` | `outflows.buckets.invoices.lines` | `purchases[]` mesmas linhas | Mapper 5.4 |
| R2 | Bundle por cartão | `buildExpenseInvoiceBundles` | `bundles[]` gross/net | `bundles[]` + `aggregateStatus` | Detalhe fatura |
| R3 | Vencimento fatura | Dia do cartão no mês | `bundles[].dates.due` | idem + `billing.dueDay` | C.6 due date |
| R4 | Fechamento | Cadastro cartão | — | `billing.closeDay` | Figma C.6 |
| R5 | Compra à vista | 1 parcela | `installmentCount` 1 | `installments[]` vazio | Pills 1× |
| R6 | Parcelado N× | `credit-installments` UI | `installmentCount` | `installments[]` + `installmentIndexInPeriod` | Anel / cronograma |
| R7 | Assinatura cartão | Categoria Assinaturas | linha recorrente | `subscriptionOnCard` + `installmentCountEffective` 1 | Chip assinatura |
| R8 | Fatura paga / pendente | Estado agregado | `bundles[].payment` | idem + `aggregateStatus` partial | Status pill |
| R9 | Linha paga na fatura | `expenseInvoiceLineAppearsPaid` | `lines[].payment` | `purchases[].payment` | Linha riscada |
| R10 | Rateio FULL | Net na lista | `sharing` na linha | idem | Valor líquido |
| R11 | Estorno / reembolso | Entradas (ganhos) | N/A em invoices bucket | Compras não incluem estorno | Fora escopo fatura |
| R12 | Limite / disponível | Carteira KPI | wallet facet | `summaryStats` + por bundle | Facet crédito |
| R13 | Household | `financeData` household | Bundle RO | mesmo payload RO | Titular vs outsider |
| R14 | Consulta read-only | — | fingerprint | fingerprint inclui rota | Sem mutação |

**Legenda:** ✅ homologado · 🔲 pendente Apple · ⚠️ parcial

| Superfície | R1–R4 | R5–R7 | R8–R10 | R11–R14 |
|------------|-------|-------|--------|---------|
| Web | ✅ | ✅ | ✅ | ✅ |
| API invoices v1 (local) | ✅ | ✅ | ✅ | ✅ (testes) |
| Apple | ✅ | ✅ | ✅ | ✅ read-only |