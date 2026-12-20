# Homologação autenticada — Web × API Cofrinhos (5.1.2)

**Host develop:** https://portal-financeiro-develop.up.railway.app  
**Rota:** `GET /api/finance/cofrinhos/read-only`  
**Sessão:** mesma cookie do portal (não usar valores fixos de fixture).

**Nota:** homologação em `0dc742b` foi **parcial** (rendimentos e `trips[].totals.aportes`). Após correções locais (ver `PHASE5_1_HOMOLOG_FIX_REPORT.md`), repetir os itens abaixo **antes** de novo deploy.

## Parâmetros por competência

| Competência | `throughYearMonth` | `chartYear` |
|-------------|-------------------|-------------|
| Nov/2026 | `2026-11` | `2026` |
| Dez/2026 | `2026-12` | `2026` |
| Jan/2027 | `2027-01` | `2027` |

Opcional: `goalYear` = ano civil das metas (default = `chartYear`).

Exemplo (DevTools → Network, logado):

```http
GET /api/finance/cofrinhos/read-only?throughYearMonth=2026-12&chartYear=2026
```

## Mapa de comparação

| O que você vê na web | Campo API | Notas |
|----------------------|-----------|--------|
| Hero — total aportado (líquido) | `summary.totalContributed` | All-time; ≠ bruto do card |
| Hero — acumulado | `summary.totalAccumulated` | Líquido + rendimento all-time |
| Hero — rendimento | `summary.totalYield` | Snapshots mensais |
| Hero — média mensal | `summary.averageMonthlyContribution` | **Bruto** por mês com movimento |
| Card caixinha — aportado (bruto) | `buckets[].grossInflowThroughMonth` | Com `throughYearMonth` da URL |
| Saldo líquido caixinha | `buckets[].netContributed` | Ledger até competência |
| Saldo com rendimento | `buckets[].netWithYield` | Líquido + yield até competência |
| Meta / % / ritmo | `buckets[].progress.*` | Metas do `goalYear` |
| Pool pendente | `pool.pendingTotal`, `pendingByMonth` | Soma **valores atuais** das saídas Pool (pós-FIFO no banco) |
| Extrato | `ledger.rows` | Filtrar no cliente com `ledger.defaultFilters` |
| Só rendimentos | `yieldHistory` | |
| Gráfico anual | `annualChart` | Mesmo `chartYear` da página |
| Viagem — aportes brutos | `trips[].totals.aportes` | Linhas `ledgerKind: aporte` |
| Viagem — gastos cofrinho | `trips[].totals.gastosCofrinho` | Requer `tripId` na despesa (orçamento) |
| Saldo disponível pessoal | `trips[].linkedBucketNetWithYield` | **≠** `totals.aportes`; é líquido+yield da caixinha |

## Presentation geral (regressão)

Para cada competência, repetir comparação já homologada na Fase 4:

```http
GET /api/finance/presentation/read-only?period=month-11&civilYear=2026
GET /api/finance/presentation/read-only?period=month-12&civilYear=2026
GET /api/finance/presentation/read-only?period=month-1&civilYear=2027
```

Ignorar apenas `meta.asOfInstant` se mudar entre chamadas.

## Checklist (preencher na sessão)

- [ ] Nov/2026 — hero summary
- [ ] Nov/2026 — cada caixinha (bruto × líquido × yield)
- [ ] Nov/2026 — pool
- [ ] Dez/2026 — idem + extrato amostral
- [ ] Jan/2027 — idem + gráfico `chartYear=2027`
- [ ] Viagem — `totals` vs orçamento web; conferir `linkedBucketNetWithYield` vs aportes brutos
- [ ] Colega household — totais **não** misturam aportes alheios

**Progresso conjunto de viagem (participantes):** pendente — não bloqueia demais superfícies.