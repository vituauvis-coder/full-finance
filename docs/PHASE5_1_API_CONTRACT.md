# API — `GET /api/finance/cofrinhos/read-only` (v1)

**Autenticação:** sessão (igual demais rotas read-only).  
**Escrita:** proibida. Não altera contratos `GET /api/finance/presentation/read-only` v1/v2.

## Query

| Parâmetro | Obrigatório | Descrição |
|-----------|-------------|-----------|
| `throughYearMonth` | não | `YYYY-MM` para saldos por caixinha (default `9999-12`) |

## Resposta

```json
{
  "presentation": {
    "meta": { "version": 1, "scope": "user-expenses", "throughYearMonth": "9999-12" },
    "summary": {
      "totalContributed": "0.00",
      "totalAccumulated": "0.00",
      "averageMonthlyContribution": "0.00",
      "totalYield": "0.00"
    },
    "pool": {
      "pendingTotal": "0.00",
      "pendingByMonth": [{ "yearMonth": "2026-11", "label": "Nov/2026", "amount": "0.00" }]
    },
    "buckets": [{
      "id": "uuid",
      "name": "string",
      "kind": "string",
      "userId": "uuid",
      "tripId": "uuid?",
      "netContributed": "0.00",
      "registeredYield": "0.00",
      "netWithYield": "0.00"
    }],
    "trips": [{
      "tripId": "uuid",
      "bucketId": "uuid?",
      "financeLines": [{ "ledgerKind": "aporte|gasto_cofrinho|outro", "amount": "0.00" }],
      "totals": { "aportes": "0.00", "gastosCofrinho": "0.00", "remaining": "0.00" }
    }]
  },
  "readOnlyMeta": { }
}
```

## Implementação

- Builder: `platform/finance-canonical` → `buildCofrinhoReadPresentation`
- Runtime: `back/finance-canonical-loader.js` (bundle `dist/`)
- Dados: `buildFinanceDataPayloadReadOnly(uid)` (mesmo bundle que web/core read-only)