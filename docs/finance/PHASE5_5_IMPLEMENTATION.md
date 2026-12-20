# Fase 5.5 — Extrato completo (implementação backend local)

**Status:** entregue para revisão — **sem deploy Railway**, sem Apple.  
**Data:** 20 dez 2026

## Arquitetura

| Item | Decisão |
|------|---------|
| Rota | `GET /api/finance/calendar/read-only` estendida |
| Builder isolado | `platform/finance-canonical/src/frentes/statement/financeStatementLedgerPresentation.ts` |
| Motores | `buildMonthLedgerItems`, `buildYearLedgerItems`, `enrichLedgerItems`, `enrichLedgerExtratoItems(ForYear)` |
| Saldo/dia | `computeWalletSaldoThroughCivilDay` + `dayBalances[]` |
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
- `dayGroups` — agrupamento por `civilDate` + `balanceEnd`
- `dayBalances` — saldo acumulado em conta por dia civil
- `movementRef` + `endpoints` — deep links read-only (presentation, invoices, cofrinhos)
- `pending` / `liquidated` / flags rateio, cofrinho, fatura

## Desempenho (fixture sintética, dez/2026, 40 linhas)

- Calendário base (sem ledger): &lt; 500 ms
- Ledger mensal adicional: &lt; 3 s; payload maior que base (esperado)
- Escopo anual: medir na homologação com dados reais antes do deploy

## Testes

| Suíte | Resultado |
|-------|-----------|
| `npm run test:finance-statement` | 6/6 |
| `finance-calendar-read-presentation.test.js` | 14/14 |
| `npm run test:finance-read-only` | 9/9 (+ contrato ledger) |
| `npm run test:finance-invoices` | regressão |
| `npm run test:finance-canonical` | regressão |
| `npm run test:finance-wallet` | regressão |

## Próximos passos (fora deste commit)

1. Revisão e OK explícito da titular.  
2. Homologação Web × API (browser) — [PHASE5_5_HOMOLOG.md](./PHASE5_5_HOMOLOG.md).  
3. Integração Apple (`FinanceStatementScreen` remoto).  
4. Deploy develop somente após aprovação.