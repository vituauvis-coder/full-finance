# Fase 5.5 — Re-homologação pós-perf (`1deb4e3`)

**Develop:** https://portal-financeiro-develop.up.railway.app  
**Publicado:** `1deb4e3` (rollback imediato: `4c6f292`)  
**Escopo:** validar equivalência financeira após otimização mecânica de `dayBalances` — **sem** Apple, escrita, 5.6, produção até OK final.

## Pré-requisitos (concluídos no checkpoint)

| Item | Evidência |
|------|-----------|
| Equivalência saldos / extrato | `finance-cash-balance-month-cache.test.js`; testes statement (dayBalances ≡ cashSaldo; concilia `computeWalletSaldoThroughCivilDay`) |
| Cache intra-request | `createFinanceCalendarReadScratch()` por chamada ao motor; rota não reutiliza scratch entre requests; chaves `year:monthIndex` no mapa mensal |
| Regressões | statement 20, read-only 9, canonical 51, invoices 22, wallet 16, calendar 14 |
| Contrato ledger | `meta.version=2` com `includeLedger`; campos homologados inalterados |

## Medições autenticadas (sem PII nos logs)

```bash
BASE=https://portal-financeiro-develop.up.railway.app
# Token titular — não commitar

for M in 11 12; do
  CY=2026; [ "$M" = "1" ] && CY=2027
  curl -sS -w "\nhttp=%{http_code} total=%{time_total}s size=%{size_download}\n" \
    -H "Authorization: Bearer $TOKEN" \
    "$BASE/api/finance/calendar/read-only?period=month-$M&civilYear=$CY&includeLedger=1&ledgerScope=month&throughDay=30"
done
# Jan/2027: period=month-1&civilYear=2027
```

No Railway (develop, `NODE_ENV` ≠ production): filtrar logs `calendar-read-only-timing` — campos `bundleDbMs`, `presentationMs`, `serializeMs`, `payloadBytes`, `motor.*` (se `FINANCE_CALENDAR_TIMING=1` no serviço).

Opcional no serviço develop: `FINANCE_CALENDAR_TIMING=1` para `meta.perf` na resposta JSON (sem dados financeiros).

## Checklist por competência

| Mês | Valores / saldos | Status extrato (fixas) | Latência &lt; limite prático | OK titular |
|-----|------------------|------------------------|------------------------------|------------|
| **Nov/2026** | 🔲 | 🔲 | 🔲 medir `total=` + logs | 🔲 |
| **Dez/2026** | 🔲 29/29, 12/12 (revalidar) | 🔲 | 🔲 | 🔲 |
| **Jan/2027** | 🔲 | 🔲 | 🔲 | 🔲 |

Referência homolog anterior: [PHASE5_5_HOMOLOG_REAUTH_DEC2026.md](./PHASE5_5_HOMOLOG_REAUTH_DEC2026.md).

## Benchmark motor (referência, sintético local)

Ver [PHASE5_5_PERF_OPTIMIZATION.md](./PHASE5_5_PERF_OPTIMIZATION.md) — não substitui medição autenticada.

## Dívida técnica (roadmap)

1. **Bundle read-only** carrega histórico financeiro integral por request — pode dominar `bundleDbMs` em bases grandes.
2. **Volume alto** de movimentos: motor pós-fix ainda ~5,8 s sintético em n=5 000; escopo ano civil multiplica meses.
3. Sem cache distribuído por design; novas otimizações **somente** com evidência pós-homolog.