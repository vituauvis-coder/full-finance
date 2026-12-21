# Fase 5.5 — Investigação: timeout nov/2026 (calendar + ledger)

**Deploy:** `4c6f292` · **Sem PII.**

## Sintoma

- **Dez/2026** e **Jan/2027** homologados via API autenticada (extrato 5.5).
- **Nov/2026**: mesma família de request com `includeLedger=1` esgota **10 s** da ferramenta de navegação em tentativas repetidas.
- Calendário **web** do mês abre normalmente.

## Ferramenta × backend

| Evidência | Conclusão |
|-----------|-----------|
| Develop anônimo: `GET …/calendar/read-only?…month-11…includeLedger=1` → **401 em ~0,6 s** | Rota viva; latência de rede/TLS baixa sem auth |
| Dez/jan homologados na mesma ferramenta | Backend **pode** responder &lt; 10 s para competências mais leves |
| Motor local: calendário **sem** `includeLedger` ≈ **6 ms**; **com** ledger ≈ **6–50 s** conforme cardinalidade | Gargalo está no bloco **ledger**, não no heatmap base |

**Hipótese provável:** para nov/2026 a soma **carga CPU do ledger** (histórico de despesas + `throughDay=30`) **ou** parse/render do JSON na ferramenta ultrapassa 10 s. Não é explicado só por “mês inválido” ou auth.

**Distinção:** até medirmos duração **autenticada** nos logs Railway, não fechamos se o limite é 100% da ferramenta ou 100% do servidor — mas o perfil local mostra que o **backend pode** ultrapassar 10 s sem alteração de regras financeiras.

## O que a request executa (um único GET)

1. `withReadOnlyTransaction` + `buildFinanceDataPayloadReadOnlyInContext(uid)` — carrega **todas** as fatias financeiras (não filtradas por mês).
2. `buildFinanceCalendarReadPresentation` — heatmap do mês (~rápido).
3. Se `includeLedger=1`: `buildFinanceStatementLedgerPresentation`:
   - `buildMonthLedgerItems` / `enrichLedgerItems` / `enrichLedgerExtratoItems` (rateios, `listPendingCashOutForProfile` sobre **todo** o histórico, recorrências, faturas).
   - `applyOfficialLedgerPaymentPresentation` + `resolveLedgerCashOutPaySlot`.
   - **`dayBalances`:** cache mensal `buildCashBalanceMonthDaySections` + até **30** dias (`throughDay=30`) — cada seção reconstrói detalhes por dia civil (custo ~O(dias²) no pior caso).

Não há segunda round-trip HTTP interna; “consultas repetidas” na homologação são **retries da ferramenta**, não duplicação no servidor por request.

## Benchmark sintético local (script)

```bash
npm run build:finance-canonical
node platform/scripts/bench-calendar-ledger-month.mjs
BENCH_N=2500 node platform/scripts/bench-calendar-ledger-month.mjs
```

| Cenário | ms (aprox.) | `ledger.lines` | `dayBalances` | Payload |
|---------|-------------|----------------|---------------|---------|
| n=800, month-11, throughDay=30 | 6 259 | 298 | 30 | 177 KB |
| n=800, month-12, throughDay=20 | 4 780 | 120 | 20 | 79 KB |
| n=2500, month-11, throughDay=30 | **50 287** | 936 | 30 | 528 KB |
| n=2500, month-12, throughDay=20 | **38 331** | 368 | 20 | 218 KB |

Interpretação: com volume alto de movimentos no histórico, **nov + throughDay=30** tende a ser **mais pesado** que dez (mais linhas de extrato + mais dias de saldo). Cenário homologado dez (**29 linhas**) está na faixa leve; nov pode ter **mais linhas efetivas** (faturas, recorrências, rateios) ainda não contadas aqui por falta de export real.

## Railway — logs (ação manual)

CLI Railway não disponível neste ambiente. No dashboard do serviço **develop** (`4c6f292`):

1. **HTTP / Application logs** — filtrar `GET /api/finance/calendar/read-only` no horário da homologação.
2. Procurar `finance-data-bundle` (timing automático quando `NODE_ENV !== 'production'` ou `FINANCE_DATA_TIMING=1`) — separa tempo de **bundle DB** vs resto.
3. Se não houver linha de erro 500 e a request **cortar aos 10 s** só na ferramenta, correlacionar com duração no load balancer (se &gt; 10 s → backend).

## Próximos passos (sem mudar regras financeiras)

1. Uma medição autenticada com `curl -w '%{time_total}'` ou Postman (fora do limite de 10 s da ferramenta) na mesma URL de nov/2026.
2. Registrar nos logs: `finance-data-bundle.totalMs`, status HTTP, tamanho aproximado do JSON (`Content-Length`).
3. Contar `presentation.ledger.meta.lineCount` em nov vs dez (homologação).
4. Otimização mecânica aplicada — ver [PHASE5_5_PERF_OPTIMIZATION.md](./PHASE5_5_PERF_OPTIMIZATION.md) (causa O(dias²) em `dayBalances`, correção `computeWalletSaldoThroughCivilDaysInMonth`).

## Status

- **Dez/2026** e **Jan/2027:** homologação API **aprovada** ([PHASE5_5_HOMOLOG_REAUTH_DEC2026.md](./PHASE5_5_HOMOLOG_REAUTH_DEC2026.md)).
- **Nov/2026:** homologação API **pendente** até medição autenticada pós-otimização (motor local ~200 ms @800 mov. synth.; perfil real a confirmar).