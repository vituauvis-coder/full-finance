# Fase 5.3 — Proposta de API `wallet/read-only`

## Endpoint

```
GET /api/finance/wallet/read-only
```

**Auth:** sessão (mesmo que presentation / calendar).

### Query

| Param | Obrigatório | Descrição |
|-------|-------------|-----------|
| `period` | não (default `month-12`) | `month-1` … `month-12` |
| `civilYear` | não (default ano corrente) | inteiro 1970–2100 |
| `throughDay` | não | dia civil de corte para saldo liquidado e slices (1–31) |

### Resposta 200

```json
{
  "presentation": { "meta": { "version": 1, "period": "month-12", "civilYear": 2026, "...": "..." },
    "summaryStats": { "monthInvoices": "0.00", "limitTotal": "0.00", "purchasingPower": "0.00", "limitUsagePct": 0, "creditCardCount": 0 },
    "accountBalance": { "throughDay": 20, "total": { "amount": "0.00" }, "byAccount": [] },
    "availableCash": { "total": { "amount": "0.00" }, "byAccount": [] },
    "groups": []
  },
  "readOnlyMeta": { "readOnly": true }
}
```

Montagem: `buildFinanceWalletReadPresentationFromBundle` → motores web.

### Erros

| Código | Condição |
|--------|----------|
| 401 | sem sessão |
| 400 | period / civilYear / throughDay inválidos |
| 500 | falha bundle / motor |

## Não altera

- `GET /api/finance/presentation/read-only` (v2 homologado).
- Calendário, cofrinhos, core read-only.

## Apple (pós-aprovação)

1. DTO `FinanceWalletReadPresentation` espelhando JSON.
2. Store + cache por `(userId, period, civilYear, throughDay)`.
3. Substituir adapter que zera facets no `FinanceWalletScreen`.
4. Falha de rede: estado `.failed` sem inventar zeros.

## Deploy

Publicação exclusiva em Railway **develop**, após gates. Produção inalterada. Rollback: SHA anterior de `origin/develop`.