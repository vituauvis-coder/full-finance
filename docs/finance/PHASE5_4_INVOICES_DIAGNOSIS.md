# Fase 5.4 — Diagnóstico (Faturas e parcelas)

## Objetivo

Expor leitura canônica de **faturas por competência civil**, **compras à vista/parceladas**, **cronograma de parcelas**, **assinaturas no cartão**, **estados de pagamento agregado/linha**, **rateios**, **limites** e **isolamento household** — sem escrita financeira e sem duplicar motores em Swift.

## Superfícies web (fonte de verdade)

| Regra | Motor / módulo |
|-------|----------------|
| Competência e lista Saídas (fatura vs fixa vs extra) | `splitExpenseLedgerRows`, `filterExpensesInPeriod`, `expense-list-period.js` |
| Bundle por cartão no mês | `buildExpenseInvoiceBundles` (`expenseLedgerBuckets.ts`) |
| Vencimento civil do cartão (não segue cobrança tardia) | `cardInvoiceDueInSingleMonth`, `resolveCreditBillingDays` |
| Parcelas e cronograma | `credit-installments.js` (`getInstallmentDueDates`, `getCreditInstallmentState`, `getCreditInstallmentIndexDueInMonthKey`) |
| Assinatura no cartão (1×/mês) | `isCardFaturaLinkedSubscription`, `creditCardAssinaturaEffectiveInstallmentCount` |
| Pago da linha na fatura | `expenseInvoiceLineAppearsPaid`, `isInstallmentDuePaidForCashOut` |
| Bruto vs líquido (rateio) | `getExpensePerInstallmentDisplayAmount`, `getExpenseSummaryContributionAmount`, `split-net.js` |
| KPI fatura / limite / disponível | `walletSummaryStats.ts`, `wallet-invoice-month.js` |
| Calendário (marcador no vencimento) | `card-invoice-ledger.js`, `cash-heatmap.js` |

## Contratos existentes

| Endpoint / superfície | Cobertura hoje | Lacuna para C.6 / detalhe fatura |
|----------------------|----------------|-----------------------------------|
| `GET /api/finance/presentation/read-only` v2 | `outflows.buckets.invoices` (linhas, `bundles[]` gross/net, paid/pending facet) | Sem `installmentIndexInPeriod`, sem `installments[]` cronológico, sem `aggregateStatus` partial, sem billing/limit por bundle |
| `GET /api/finance/wallet/read-only` | Facet `credit` (fatura do mês, limite, dias) | Não lista compras nem parcelas |
| `GET /api/finance/calendar/read-only` | `faturas[]` por dia de vencimento | Sem detalhe de compra/parcela |

## Lacunas Apple (pré-5.4)

- `FinanceCanonicalLedgerAdapter.cardPurchaseDetail` envia `installments: []` no remoto.
- `installmentIndex` ausente no contrato v2 consumido hoje.

## Decisão arquitetural

- **Nova rota** `GET /api/finance/invoices/read-only` (v1) — mesma motivação das fases 5.2/5.3: payload focado, sem aumentar o v2 homologado.
- Montagem via **`buildCanonicalOutflowBuckets`** + enriquecimento com motores `credit-installments` e `walletSummaryStats` — **zero** motor novo em Swift.

## Fora de escopo (5.4)

- Escrita (pagar fatura, marcar parcela).
- Fase 5.5.
- Migrations e alterações em produção.