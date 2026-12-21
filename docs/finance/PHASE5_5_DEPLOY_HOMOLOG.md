# Fase 5.5 — Deploy develop + homologação Web × API

**Ambiente:** `https://portal-financeiro-develop.up.railway.app` (branch `develop`)  
**Escopo:** extrato via `calendar/read-only?includeLedger=1` — **sem** Apple, escrita, 5.6, produção.

## Gates pré-deploy

### `4c6f292` (20 dez 2026)

| Gate | Resultado |
|------|-----------|
| Consistência `dayBalances` × `semantics=cashSaldo` | Teste motor dedicado |
| `throughDay` limita `dayBalances` | Teste motor |
| Status extrato × web (`applyOfficialLedgerPaymentPresentation`) | `finance-ledger-payment-presentation.test.js` |
| Semântica `liquidated` ≠ `pending` | `isSettledCashMovement` — [PHASE5_5_LEDGER_LIQUIDATED_SEMANTICS.md](./PHASE5_5_LEDGER_LIQUIDATED_SEMANTICS.md) |
| Homolog dez (estrutural, sem PII) | Paridade 29-equivalente motor + 12 saldos no fixture |
| Regressão | `test:finance-statement` 19/19, calendar 14/14, read-only 9/9, invoices 22, canonical 51, wallet 16 |

### `1deb4e3` (21 dez 2026 — **reprovado** na re-homolog)

Saldos diários Web×API: nov **0/20**, dez **0/12**, jan **6/7**. Ver [PHASE5_5_PERF_REGRESSION_DIAGNOSIS.md](./PHASE5_5_PERF_REGRESSION_DIAGNOSIS.md).

### `a6b2dd0` / `9abe354` (21 dez 2026 — perf com equivalência, aprovado)

| Gate | Resultado |
|------|-----------|
| Equivalência diária | `computeWalletSaldoThroughCivilDaysInMonth` ≡ `computeWalletSaldoThroughCivilDay` (todos os dias); cache ≡ referência |
| Rateio / projeção / herdado | Testes: rateio aceito, estorno folha, jan/15 `walletGains`, homolog dez fixture, wallet patrimonial |
| Isolamento cache | `createFinanceCalendarReadScratch()` por request; chaves `year:monthIndex` (+ `:wg` só ledger) |
| Semântica `4c6f292` | dayBalances + `walletGains` fallback; contratos ledger inalterados |
| Regressão | statement **23**, calendar **14**, read-only **9**, invoices **22**, canonical **51** (incl. cofrinhos), wallet **16** |
| Benchmark | [PHASE5_5_PERF_OPTIMIZATION.md](./PHASE5_5_PERF_OPTIMIZATION.md) — ~5× vs `4c6f292` @ n≈800 |

### Benchmark sintético

`FINANCE_LEDGER_BENCH_LOG=1 npm run test:finance-statement` · `node platform/scripts/bench-calendar-ledger-month.mjs`

## Checkpoint Git

| Papel | SHA | Notas |
|-------|-----|--------|
| **Rollback develop (pré-perf)** | `4c6f292` | Último homolog dez/jan sem otimização `dayBalances` |
| **Rollback develop (pré-status-fix)** | `b16038b` | 5.5 ledger sem `applyOfficial…` |
| **Rollback imediato** | `4c6f292` | Pré-perf homologado dez/jan (sem passe único) |
| **Deploy develop atual** | **`a6b2dd0`** (`9abe354` fix; tip docs **`a7ce618`**) | Publicado 21 dez 2026 — perf com equivalência oficial |
| Histórico reprovado | `1deb4e3` | Mapa mensal cashSaldo sem `splitRequests` |

### Rollback develop

```bash
# Voltar pré-perf homologado (sem otimização de saldo)
git push origin 4c6f292:develop

# Voltar só otimização defeituosa (manter fix 9abe354 local)
git push origin 1deb4e3:develop

# Voltar só correção de status / liquidated
git push origin b16038b:develop

# Voltar pré-5.5 (fatura 5.4)
git push origin fbd3c57:develop
```

## Smoke pós-deploy

```bash
BASE=https://portal-financeiro-develop.up.railway.app

curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/health"
# → 200

curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/finance/invoices/read-only"
# → 401

curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/finance/calendar/read-only"
# → 401

curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/finance/presentation/read-only"
# → 401

curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/finance/wallet/read-only"
# → 401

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
| Nov/2026 | 🔲 Re-homolog pós-perf — ver [PHASE5_5_POST_DEPLOY_REHOMOLOG.md](./PHASE5_5_POST_DEPLOY_REHOMOLOG.md) |
| Dez/2026 | 🔲 Revalidar após `1deb4e3` |
| Jan/2027 | 🔲 Revalidar após `1deb4e3` |

Checklist: [PHASE5_5_HOMOLOG.md](./PHASE5_5_HOMOLOG.md) · homolog pré-perf: [PHASE5_5_HOMOLOG_REAUTH_DEC2026.md](./PHASE5_5_HOMOLOG_REAUTH_DEC2026.md)

### Métricas develop (sem PII)

Logs `calendar-read-only-timing`: `bundleDbMs`, `presentationMs`, `serializeMs`, `payloadBytes`, `period`, `includeLedger`. Com `FINANCE_CALENDAR_TIMING=1`: `motor.ledgerDayBalancesMs`, etc.

**Aguardar OK explícito** antes de Apple / produção / 5.6.