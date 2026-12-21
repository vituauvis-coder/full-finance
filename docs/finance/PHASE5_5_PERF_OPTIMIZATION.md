# Fase 5.5 — Otimização mecânica (calendar + ledger)

**Branch:** `feat/finance-canonical-5a-ledgers` (worktree `finance-core-read-only`)  
**Escopo:** sem alteração de regras financeiras, schema DB ou cache distribuído.  
**Não deployado** em Railway / Apple / 5.6.

## Causa raiz

1. **`dayBalances` (≈99% do tempo em cenários sintéticos n≈800):** `buildCashBalanceMonthSnapshotCache` chamava `computeWalletSaldoThroughCivilDay` **uma vez por dia civil**. Cada chamada executava `computeWalletSaldoByAccount`, que reitera dias `1..D` com `buildDayDetailItemsTyped` — custo **O(dias² × buildDayDetail)** no mês.
2. **Intra-request:** `listPendingCashOutForProfile` podia repetir entre enrich ano/mês; calendário `cashSaldo` e ledger não compartilhavam mapa mensal `cashSaldo`.
3. **Rota HTTP:** tempo de bundle DB vs apresentação não era separado de forma consistente para diagnóstico.

**Fora do motor (inalterado neste passo):** o bundle read-only ainda carrega o histórico financeiro inteiro por request — limita ganho em produção com base muito grande, mesmo com motor rápido.

## Alterações

| Área | Mudança |
|------|---------|
| `walletSaldoByAccount.ts` | `computeWalletSaldoThroughCivilDaysInMonth` — um passe no mês reutilizando `byDay` (`buildMonthDayDetailItemsMap` cashSaldo). |
| `cashBalanceMonthHistory.ts` | Cache mensal único + `byDay` compartilhado em `buildCashBalanceMonthDaySections`. |
| `financeCalendarReadScratch.ts` | Scratch intra-request: `cashBalanceMonths`, `pendingCashOuts`, `perf` (`FINANCE_CALENDAR_TIMING=1`). |
| `ledgerExtratoEnrichment.ts` | `pendingCashOuts` opcional reutilizado no enrich. |
| `financeStatementLedgerPresentation.ts` | Métricas `ledgerBuildItemsMs`, `ledgerEnrichMs`, `ledgerSerializeMs`, `ledgerDayBalancesMs`. |
| `financeCalendarReadPresentation.ts` | Repasse de `scratch`; `meta.perf` só com flag explícita. |
| `finance-read-only.routes.js` | `calendar-read-only-timing`: `bundleDbMs`, `presentationMs`, `serializeMs`, `payloadBytes`. |
| Testes | `finance-cash-balance-month-cache.test.js` — equivalência cache × `computeWalletSaldoThroughCivilDay`. |
| Script | `bench-calendar-ledger-month.mjs` — tamanhos 100…5000. |

## Diagnóstico (`meta.perf` / logs)

Com `FINANCE_CALENDAR_TIMING=1` na apresentação:

- `calendarHeatmapMs`
- `ledgerBuildItemsMs`, `ledgerEnrichMs`, `ledgerSerializeMs`, `ledgerDayBalancesMs`, `ledgerTotalMs`
- `calendarPresentationMs`

Na rota (develop / `NODE_ENV !== production` ou `FINANCE_DATA_TIMING=1` no bundle):

- `calendar-read-only-timing` → `bundleDbMs`, `presentationMs`, `serializeMs`, `totalMs`, `payloadBytes`

**Nov/2026 autenticado (Railway):** CLI indisponível aqui. Medição recomendada (sem PII nos logs):

```bash
FINANCE_CALENDAR_TIMING=1 curl -w '\n%{time_total}\n' -H "Authorization: Bearer …" \
  'https://…/api/finance/calendar/read-only?period=month-11&civilYear=2026&includeLedger=1&throughDay=30'
```

Correlacionar `time_total` com `calendar-read-only-timing` e tamanho do payload.

## Benchmark sintético (motor local, pós-otimização)

`month-11`, `throughDay=30`, `includeLedger=1`, `ledgerScope=month`, warmup + 1 amostra.

| n (despesas synth.) | Antes (ms) | Depois (ms) | Δ |
|---------------------|------------|-------------|---|
| 100 | ~375* | **14** | −96% |
| 500 | ~2 865* | **118** | −96% |
| 800 | **6 259** | **198** | −97% |
| 2 500 | **50 287** | **1 407** | −97% |
| 5 000 | (não medido) | **5 819** | — |

\*100/500: primeira medição neste script pós-fix; 800/2500: [PHASE5_5_NOV_2026_PERF_INVESTIGATION.md](./PHASE5_5_NOV_2026_PERF_INVESTIGATION.md).

**Meta &lt;2 s (mensal representativo):** atingida no sintético até **n≈2 500**; **n=5 000** permanece acima (~5,8 s). Perfil real nov/2026 depende de cardinalidade e enriquecimento (faturas/recorrências) — homologar após deploy autorizado.

**Decomposição pós-fix (n=800):** `ledgerDayBalancesMs` ≈ 47 ms (antes ≈ 6 873 ms).

## Equivalência

- Suítes: `test:finance-statement` (20), `test:finance-read-only` (9), `test:finance-canonical` (51), `test:finance-invoices` (22), `test:finance-wallet` (16), `finance-calendar-read-presentation` (14).
- Teste dedicado: saldos diários do cache ≡ `computeWalletSaldoThroughCivilDay` e ≡ seções mensais existentes.
- Contratos homologados (campos ledger, `liquidated`, `dayGroups`, `throughDay`) inalterados.

## Riscos restantes

1. Bundle DB full-history por request — dominante se base &gt;&gt; benchmark sintético.
2. Escopo **ano** + `fullCivilYear` ainda percorre 12 meses de saldo (otimizado por mês, não eliminado).
3. `meta.perf` só com `FINANCE_CALENDAR_TIMING=1` (evita drift de contrato em produção).
4. Homologação **nov/2026** na API develop permanece pendente até medição autenticada pós-merge.

## Dívida técnica (roadmap — sem novo trabalho sem evidência)

| Item | Impacto | Direção futura (não escopo deste deploy) |
|------|---------|------------------------------------------|
| Bundle read-only integral | `bundleDbMs` | Fatiar carga por competência / projeção incremental |
| Cardinalidade alta (5k+ mov.) | `presentationMs` / serialização | Perfil real + medição Railway antes de novo patch |
| Ano civil + ledger | 12× cache mensal | Aceitável após fix O(dias²); monitorar |

**Deploy develop:** rollback `4c6f292` após re-homolog reprovada — ver [PHASE5_5_PERF_REGRESSION_DIAGNOSIS.md](./PHASE5_5_PERF_REGRESSION_DIAGNOSIS.md). Correção local no branch de investigação.

### Benchmark pós-correção (motor, mesmo script)

| n | `1deb4e3` defeituoso (ms) | Corrigido (ms) | `4c6f292` ref. (ms) |
|---|--------------------------|----------------|---------------------|
| 800 | 198 | **1280** | ~6259 |
| 2500 | 1407 | **8896** | ~50287 |
| 5000 | 5819 | **35244** | ~209497 |

A correção mantém ganho ~5× vs pré-perf em n=800, com equivalência ao motor oficial.

## Status homologação

- Dez/jan: aprovados (docs anteriores).
- Nov/2026: motor local deixa de explicar timeout por O(dias²) nos saldos; validar na API com timing acima.