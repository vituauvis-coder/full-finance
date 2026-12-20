# Fase 5.4 — Proposta de API `invoices/read-only`

## Endpoint

```
GET /api/finance/invoices/read-only
```

**Auth:** sessão (igual wallet / presentation).

### Query

| Param | Default | Descrição |
|-------|---------|-----------|
| `period` | `month-12` | `month-1` … `month-12` (competência civil) |
| `civilYear` | ano corrente | 1970–2100 |
| `throughDay` | regra web | Dia civil (meta; não altera competência da fatura) |

### Resposta 200 (versão 1)

```json
{
  "presentation": {
    "meta": {
      "version": 1,
      "period": "month-12",
      "civilYear": 2026,
      "civilMonth": 12,
      "monthIndex": 11,
      "throughDay": 20,
      "currency": "BRL",
      "timeZone": "America/Recife",
      "competenceMonthKey": "2026-12"
    },
    "summaryStats": {
      "monthInvoices": "0.00",
      "limitTotal": "0.00",
      "purchasingPower": "0.00",
      "limitUsagePct": 0,
      "creditCardCount": 0
    },
    "bucket": {
      "amount": "0.00",
      "count": 0,
      "paid": { "amount": "0.00", "count": 0 },
      "pending": { "amount": "0.00", "count": 0 },
      "partial": { "amount": "0.00", "count": 0, "dataAvailable": false }
    },
    "bundles": [
      {
        "id": "invoice-row:…",
        "accountId": "…",
        "cardName": "Visa",
        "grossAmount": "0.00",
        "netAmount": "0.00",
        "aggregateStatus": "paid|pending|partial (parcial = linhas com `invoicePayment` pago e pendente na mesma fatura; bruto≠líquido/rateio não implica parcial)",
        "billing": { "closeDay": 3, "dueDay": 10 },
        "limit": "5000.00",
        "invoiceAmountInPeriod": "80.00",
        "availableCredit": "4920.00",
        "purchaseIds": ["…"],
        "payment": { "status": "pending", "isPaid": false, "basis": "invoice_aggregate_row" },
        "dates": { "due": "2026-12-10", "dueDataAvailable": true, "settlement": null, "settlementDetail": {} }
      }
    ],
    "purchases": [
      {
        "id": "…",
        "baseExpenseId": "…",
        "amount": "0.00",
        "grossAmount": "0.00",
        "sharing": { "grossAmount": "100.00", "netAmount": "60.00" },
        "installmentIndexInPeriod": 3,
        "installmentCountEffective": 6,
        "subscriptionOnCard": false,
        "installments": [
          {
            "index": 1,
            "total": 6,
            "due": "2026-10-15",
            "dueDataAvailable": true,
            "amount": "100.00",
            "payment": { "status": "pending", "isPaid": false }
          }
        ],
        "payment": { "status": "pending", "isPaid": false },
        "dates": { "competence": "…", "due": "…", "settlement": null, "settlementDetail": {} }
      }
    ]
  },
  "readOnlyMeta": { "readOnly": true }
}
```

Builder: `buildFinanceInvoicesReadPresentation` em `platform/finance-canonical`.

### Erros

| Código | Condição |
|--------|----------|
| 401 | sem sessão |
| 400 | `period` / `civilYear` / `throughDay` inválidos |
| 500 | falha bundle / motor |

## Paridade

- `bundles[]` e `bucket` ≡ `presentation/read-only` v2 (`outflows.buckets.invoices`).
- `summaryStats.monthInvoices` ≡ `wallet/read-only` (fatura pendente do mês civil).

## Apple (após aprovação)

1. DTO + adapter espelhando `purchases[].installments` e `installmentIndexInPeriod`.
2. Substituir `installments: []` em `FinanceCanonicalLedgerAdapter.cardPurchaseDetail`.
3. Falha de rede: `.failed` — sem mock fabricado no remoto.

## Deploy

Somente **develop** após gates e OK explícito. Produção inalterada.