# Fase 5.5 — Re-homolog perf reprovada: diagnóstico (`1deb4e3`)

**Develop:** rollback para `4c6f292` (21 dez 2026). **Sem novo deploy.**

## Sintoma autenticado (Web × API)

| Competência | Lançamentos | Saldos diários |
|-------------|-------------|----------------|
| Nov/2026 | 49/49 | **0/20** |
| Dez/2026 | 29/29 | **0/12** |
| Jan/2027 | 12/12 | **6/7** (dia **15**) |

Status, ids, cofrinho, fatura pendente: preservados. Timeout de nov resolvido no motor defeituoso.

## Causa raiz (evidência)

A regressão **não** foi “cache entre usuários” (scratch por request). Foi **reuso do mapa `buildMonthDayDetailItemsMap` com opções diferentes** do motor oficial de saldo:

| Caminho | Ganhos | `splitRequests` | `cashSaldo` no detalhe |
|---------|--------|-----------------|------------------------|
| **`computeWalletSaldoByAccount`** (referência homologada) | `userGains` completos | **sim** | `buildDayDetailItemsTyped` por dia |
| **`buildCashSaldoMonthByDay`** (`1deb4e3`) | filtrados (`gainCountsAsIncome` + estorno folha) | **não** | mapa mensal `cashSaldo: true` |

Esse mapa alimentava `computeWalletSaldoThroughCivilDaysInMonth({ byDay })`, substituindo o cálculo dia a dia. Com rateios aceitos, o valor líquido no mapa permanece **bruto** → saldo acumulado errado em **todos** os dias com impacto (nov/dez **0/N**). Jan com menos combinações rateio+movimento explica **6/7**, com divergência no dia **15** (projeção `calendarWalletGains` / mês seguinte sem linhas liquidadas no detalhe).

Teste que reproduz: `wallet-saldo-series-equivalence.test.js` (“rateio aceito: mapa cashSaldo sem splitRequests diverge”).

Correção secundária: totais diários no cache passam a usar `mapSlices` (como `computeWalletSaldoThroughCivilDay`), não soma crua do `Map` de instituições.

## Correção local (checkpoint pendente)

1. `computeWalletSaldoThroughCivilDaysInMonth` — só `buildDayDetailItemsTyped` + `cashSaldo` + `splitRequests`; **sem** `byDay` externo; total via `mapSlices`.
2. `buildCashBalanceMonthSnapshotCache` — paridade `4c6f292`: detalhe para totais **sem** flag `cashSaldo`; `balanceEnd` com regra ledger (linhas liquidadas → `userGains`; senão → `walletGains`).
3. Ledger repassa `calendarWalletGains` ao cache (como fallback homologado).

## Próximo passo

- Rodar suítes + benchmark; commit de correção em branch (sem Railway até nova homolog).
- Re-homolog: [PHASE5_5_POST_DEPLOY_REHOMOLOG.md](./PHASE5_5_POST_DEPLOY_REHOMOLOG.md)