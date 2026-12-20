# Fase 5.5 — Deploy develop + homologação Web × API

**Ambiente:** `https://portal-financeiro-develop.up.railway.app` (branch `develop`)  
**Escopo:** extrato via `calendar/read-only?includeLedger=1` — **sem** Apple, escrita, 5.6, produção.

## Gates pré-deploy (20 dez 2026)

| Gate | Resultado |
|------|-----------|
| Consistência `dayBalances` × `semantics=cashSaldo` (mês + `throughDay`) | Teste motor `dayBalances ≡ calendar` |
| `throughDay` limita `dayBalances` no mês consultado | Teste motor dedicado |
| `carry` + motores web (`buildMonthLedgerItems`, enrich extrato) | Paridade ids/valores |
| IDs ano `monthIndex:day:…` | `buildYearLedgerItems` + mapa mensal |
| Sem zerar inválidos | `amountDataAvailable: false`, `amount: null` |
| Desempenho sintético | Ver tabela abaixo |
| Regressão | `test:finance-statement` 8/8, calendar 14/14, read-only 9/9, invoices 22, canonical 51, wallet 16 |

### Benchmark sintético (fixture espalhada no ano civil 2026, `now` = 20/dez)

| N lançamentos | Escopo | Latência (ms) | Payload JSON (bytes) | Linhas |
|---------------|--------|---------------|----------------------|--------|
| 100 | month | ~57 | ~12 400 | 6 |
| 100 | year | ~344 | ~74 300 | 94 |
| 500 | month | ~283 | ~25 000 | 30 |
| 500 | year | ~1 555 | ~262 000 | 471 |
| 2 000 | month | ~1 175 | ~71 600 | 119 |
| 2 000 | year | ~6 119 | ~965 000 | 1 881 |

Otimizações aplicadas (sem novas regras financeiras):

- `dayGroups[]` usa `lineIds` (sem duplicar objetos de `lines`).
- `buildYearLedgerItems` usa `buildMonthDayDetailItemsMap` (paridade mensal).
- Visão **anual**: `dayBalances` só nos dias com movimento no extrato (alinhado a `dayGroups`).
- Cache de seções `cashSaldo` por mês no builder mensal.

## Checkpoint Git

| Papel | SHA | Notas |
|-------|-----|--------|
| **Rollback develop (pré-5.5)** | `fbd3c57` (+ docs `de915b1`) | Fase 5.4 homologada |
| **Deploy 5.5** | `54654ea` (histórico: `47eecfb` ledger, gates neste SHA) | develop Railway |

### Rollback develop

```bash
git push origin fbd3c57:develop
# ou só código: git push origin <sha-anterior-ledger>:develop
```

Revalidar smoke abaixo após rollback.

## Smoke pós-deploy (anônimo / sem escrita)

```bash
BASE=https://portal-financeiro-develop.up.railway.app

# Health / auth
curl -s -o /dev/null -w "%{http_code}" "$BASE/api/finance/invoices/read-only"
# esperado: 401

# Calendário v1 inalterado (autenticado — substituir cookie/token)
# GET .../calendar/read-only?period=month-12&civilYear=2026 → meta.version 1, sem ledger

# Ledger opt-in
# GET .../calendar/read-only?period=month-12&civilYear=2026&includeLedger=1&ledgerScope=month
# → meta.version 2, ledger.lines[], ledger.dayBalances[], dayGroups[].lineIds
```

## Homologação autenticada — competências

Titular valida **Web × API** (mesmos totais previsto/liquidado, saldos, faturas, cofrinhos, rateios).

| Competência | Web (referência) | API |
|-------------|------------------|-----|
| Nov/2026 | Extrato + calendário `cashSaldo` | `includeLedger=1&ledgerScope=month` + `semantics=cashSaldo` |
| Dez/2026 | Idem | Idem |
| Jan/2027 | Idem (projeções/recorrências) | Idem |

Checklist detalhado: [PHASE5_5_HOMOLOG.md](./PHASE5_5_HOMOLOG.md).

**Aguardar OK explícito da titular após homologação** antes de Apple / produção / 5.6.