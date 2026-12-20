# Fase 5.5 — Plano de homologação (Extrato)

**Pré-requisito:** revisão aprovada da implementação local + deploy develop (quando autorizado).  
**Sem PII em git.**

## API

```http
GET /api/finance/calendar/read-only?period=month-12&civilYear=2026&includeLedger=1&ledgerScope=month
GET /api/finance/calendar/read-only?...&ledgerScope=day&ledgerDay=15
GET /api/finance/calendar/read-only?period=civil-year&civilYear=2026&includeLedger=1&ledgerScope=year
```

## Checklist Web × API

| # | Verificação |
|---|-------------|
| 1 | Painel Carteira / Resumo — extrato mensal: mesmas linhas que `ledger.lines` (ordem e valores) |
| 2 | Saldo ao fim do dia na web = `dayBalances[].balanceEnd` |
| 3 | Recorte dia no calendário = `ledgerScope=day` |
| 4 | Cofrinho viagem visível no extrato; heatmap `cashFlow` sem duplicar saída |
| 5 | Fatura agregada no extrato; compras detalhadas via `invoices/read-only` |
| 6 | Rateio pendente / aceito — flags e líquidos |
| 7 | Nov/2026, Dez/2026, Jan/2027 — virada de ano e competência futura |
| 8 | Calendário **sem** `includeLedger` inalterado (v1) |

## Regressão obrigatória

Presentation v2, wallet v1, calendar v1 (sem flag), invoices v2, cofrinhos v2 — suítes automatizadas verdes.

## Resultado

| Data | Aprovador | Web × API | Apple | Deploy develop |
|------|-----------|-----------|-------|----------------|
| | | 🔲 | 🔲 (pós-backend) | 🔲 |