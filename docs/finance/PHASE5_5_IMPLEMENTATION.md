# Fase 5.5 — Extrato completo (implementação backend local)

**Status:** gates pré-deploy atendidos — deploy develop autorizado pela titular (condicional cumprida).  
**Data:** 20 dez 2026

## Arquitetura

| Item | Decisão |
|------|---------|
| Rota | `GET /api/finance/calendar/read-only` estendida |
| Builder isolado | `platform/finance-canonical/src/frentes/statement/financeStatementLedgerPresentation.ts` |
| Motores | `buildMonthLedgerItems`, `buildYearLedgerItems`, `enrichLedgerItems`, `enrichLedgerExtratoItems(ForYear)` |
| Saldo/dia | `cashSaldo`: seções mensais em cache; ano civil só dias com movimento; paridade calendário |
| Opt-in | `includeLedger=1` — calendário **v1** inalterado sem flag |

## Query

| Parâmetro | Valores | Notas |
|-----------|---------|--------|
| `includeLedger` | `1` / `true` | Ausente → comportamento 5.2 |
| `ledgerScope` | `day` \| `month` \| `year` | Default `month` |
| `ledgerDay` | 1–31 | Obrigatório com `ledgerScope=day` se não houver `detailDay` |

`meta.version` = **2** somente com `includeLedger=1`; caso contrário **1**.

## Payload `ledger`

- `carry` — saldo herdado do mês (`walletMonthFlowCarryBeforeCivilMonth`)
- `lines` — lista enriquecida (paridade web)
- `dayGroups` — `civilDate`, `balanceEnd`, `lineIds[]` (sem duplicar `lines`)
- `dayBalances` — saldo acumulado em conta por dia civil
- `movementRef` + `endpoints` — deep links read-only (presentation, invoices, cofrinhos)
- `pending` / `liquidated` / flags rateio, cofrinho, fatura

## Desempenho

Ver tabela em [PHASE5_5_DEPLOY_HOMOLOG.md](./PHASE5_5_DEPLOY_HOMOLOG.md). Comando com log: `FINANCE_LEDGER_BENCH_LOG=1 npm run test:finance-statement`.

## Testes

| Suíte | Resultado |
|-------|-----------|
| `npm run test:finance-statement` | 8/8 |
| `finance-calendar-read-presentation.test.js` | 14/14 |
| `npm run test:finance-read-only` | 9/9 (+ contrato ledger) |
| `npm run test:finance-invoices` | regressão |
| `npm run test:finance-canonical` | regressão |
| `npm run test:finance-wallet` | regressão |

## Deploy e homologação

1. [PHASE5_5_DEPLOY_HOMOLOG.md](./PHASE5_5_DEPLOY_HOMOLOG.md) — checkpoint, rollback, smoke.  
2. [PHASE5_5_HOMOLOG.md](./PHASE5_5_HOMOLOG.md) — Nov/Dez/2026 + Jan/2027.  
3. **Aguardar OK pós-homolog autenticada** antes de Apple / 5.6 / produção.