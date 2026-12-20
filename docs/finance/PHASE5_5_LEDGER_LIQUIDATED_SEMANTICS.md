# Fase 5.5 — Semântica de `pending`, `status` e `liquidated`

Campos em `presentation.ledger.lines[]` (API) alinhados ao `DashboardMonthLedger` (web).

## Separação

| Campo | Significado | Motor / referência |
|-------|-------------|-------------------|
| `pending` | Pagamento ou recebimento **ainda em aberto** no extrato (coluna de ação, ícone schedule) | `applyOfficialLedgerPaymentPresentation` + `expenseRowAppearsPaid` / `expenseRowCanConfirmCashOut` |
| `status` | Rótulo legível (`Pago`, `Pendente`, `Recebido`, `Confirmar pagamento`, …) | Mesmo passo; heatmap base só para linhas sem regra de cash-out |
| `liquidated` | **Impacto efetivo no caixa** («Saldo em conta») | `isSettledCashMovement` — **não** é sinônimo de `pending === false` |
| `cashOutPaySlot` | UI de confirmação (`todo` / `done` / `none`) | `resolveLedgerCashOutPaySlot` |

Sem impacto no caixa **não** implica `pending: true` (ex.: gasto `paidFromCofrinho` → `pending: false`, `liquidated: false`).

## Casos homologados

| Caso | `pending` | `liquidated` | Notas |
|------|-----------|--------------|--------|
| Despesa fixa quitada na competência | `false` | `true` se debitada no caixa | `status: Pago`; slot `done` quando couber |
| Despesa aguardando confirm-cash-out | `true` | `false` | `status: Confirmar pagamento`; slot `todo` |
| Entrada recebida / pendente | `false` / `true` | `true` / `false` | `Recebido` × `gainSettledInCashAccount` |
| Fatura cartão paga no mês | `false` | `true` | `collectCardInvoiceCashOutPlans.allSettled` |
| Gasto Cofrinho viagem | `false` | `false` | Linha no extrato; heatmap `cashFlow` não duplica saída |
| Aporte / movimento só reserva Cofrinho | conforme movimento | `false` se não debita conta | Fora do «Saldo em conta» |
| Rateio **pendente** (`rateioPendente`) | `true` | `false` | Linha sintética `kind: rateio` |
| Rateio **aceito** | na despesa líquida | débito confirmado → `true` | Sem linha pendente extra |
| Estorno folha **recebido** | `false` | `true` quando no caixa | `isPayrollLoanEstornoGain` no extrato |
| **Expectativa** de estorno | `true` | `false` | `estornoExpectativa`; não entra no saldo |

## Homologação dez/2026 (titular)

Critérios preservados por regressão motor (sem persistir PII no repositório):

- **29/29** títulos/valores — paridade `enrichLedgerExtratoItems` × API (`finance-statement-ledger-read-presentation`).
- **12/12** saldos — `dayBalances` × calendário `semantics=cashSaldo`.
- **Status fixas** — `finance-ledger-payment-presentation.test.js` + `applyOfficialLedgerPaymentPresentation`.

Re-homologação autenticada confirma os mesmos contadores na conta real após deploy.