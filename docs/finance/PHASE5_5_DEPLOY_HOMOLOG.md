# Fase 5.5 — Deploy develop + homologação Web × API

**Ambiente:** `https://portal-financeiro-develop.up.railway.app` (branch `develop`)  
**Escopo:** extrato via `calendar/read-only?includeLedger=1` — **sem** Apple, escrita, 5.6, produção.

## Gates pré-deploy (20 dez 2026)

| Gate | Resultado |
|------|-----------|
| Consistência `dayBalances` × `semantics=cashSaldo` | Teste motor dedicado |
| `throughDay` limita `dayBalances` | Teste motor |
| Status extrato × web (`applyOfficialLedgerPaymentPresentation`) | `finance-ledger-payment-presentation.test.js` |
| Semântica `liquidated` ≠ `pending` | `isSettledCashMovement` — [PHASE5_5_LEDGER_LIQUIDATED_SEMANTICS.md](./PHASE5_5_LEDGER_LIQUIDATED_SEMANTICS.md) |
| Homolog dez (estrutural, sem PII) | Paridade 29-equivalente motor + 12 saldos no fixture |
| Regressão | `test:finance-statement` 19/19, calendar 14/14, read-only 9/9, invoices 22, canonical 51, wallet 16 |

### Benchmark sintético

Ver tabela em revisões anteriores (`FINANCE_LEDGER_BENCH_LOG=1 npm run test:finance-statement`).

## Checkpoint Git

| Papel | SHA | Notas |
|-------|-----|--------|
| **Rollback develop (pré-status-fix)** | `b16038b` | 5.5 ledger sem `applyOfficial…` |
| **Rollback develop (ledger + gates)** | `54654ea` | Primeiro deploy 5.5 |
| **Deploy develop atual** | `4c6f292` (+ docs `3444911`) | `87ef730` (status) + `liquidated` = `isSettledCashMovement` |

### Rollback develop

```bash
# Voltar só correção de status / liquidated
git push origin b16038b:develop

# Voltar pré-5.5 (fatura 5.4)
git push origin fbd3c57:develop
```

## Smoke pós-deploy

```bash
BASE=https://portal-financeiro-develop.up.railway.app

curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/finance/invoices/read-only"
# → 401

curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/health"
# → 200

# Autenticado — Extrato 5.5
# GET $BASE/api/finance/calendar/read-only?period=month-12&civilYear=2026&includeLedger=1&ledgerScope=month
# meta.version=2, ledger.lines[], ledger.meta.lineFields.liquidated documentado

# Calendário v1 inalterado
# GET .../calendar/read-only?period=month-12&civilYear=2026  (sem includeLedger)
# meta.version=1, sem ledger
```

## Homologação autenticada (pós-publicação)

| Competência | Status |
|-------------|--------|
| Nov/2026 | 🔲 Re-homolog titular |
| Dez/2026 | 🔲 Re-homolog (29/29, 12/12, status fixas) |
| Jan/2027 | 🔲 Re-homolog titular |

Checklist: [PHASE5_5_HOMOLOG.md](./PHASE5_5_HOMOLOG.md) · parcial dez: [PHASE5_5_HOMOLOG_PARTIAL_DEC2026.md](./PHASE5_5_HOMOLOG_PARTIAL_DEC2026.md)

**Aguardar OK explícito** antes de Apple / produção / 5.6.