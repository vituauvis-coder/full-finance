# Fase 5.5 — Plano de homologação (Extrato)

**Pré-requisito:** deploy develop 5.5 publicado — ver [PHASE5_5_DEPLOY_HOMOLOG.md](./PHASE5_5_DEPLOY_HOMOLOG.md).  
**Sem PII em git.**

## API

```http
GET /api/finance/calendar/read-only?period=month-12&civilYear=2026&includeLedger=1&ledgerScope=month
GET /api/finance/calendar/read-only?...&ledgerScope=day&ledgerDay=15
GET /api/finance/calendar/read-only?period=civil-year&civilYear=2026&includeLedger=1&ledgerScope=year
```

## Competências obrigatórias

### Novembro/2026

- `period=month-11&civilYear=2026` + `includeLedger=1&ledgerScope=month`
- Calendário `semantics=cashSaldo`: cada `month.days[d].balanceEnd` = `ledger.dayBalances` (mesmo `throughDay`)
- Faturas cartão com vencimento em nov — status cabeçalho × extrato (regressão 5.4)

### Dezembro/2026

- Idem `month-12`; cofrinhos viagem no extrato, saída zerada no heatmap `cashFlow`
- Inter PJ/PF/PicPay — amostra homologada 5.4

### Janeiro/2027

- `month-1&civilYear=2027` — recorrências, VR projetado, competência futura
- Extrato anual `period=civil-year&civilYear=2026&ledgerScope=year`: soma coerente com meses 1–12

## Checklist Web × API

| # | Verificação |
|---|-------------|
| 1 | Extrato mensal web = `ledger.lines` (ordem, ids `day:…`, valores, `pending`) |
| 2 | Saldo fim do dia web = `dayBalances[].balanceEnd` (`balanceSemantics=cashSaldo`) |
| 3 | `ledgerScope=day&ledgerDay=N` = recorte do mensal |
| 4 | Cofrinho viagem; heatmap sem duplicar |
| 5 | Linhas fatura + `GET invoices/read-only` |
| 6 | Rateio pendente/aceito; estornos |
| 7 | Competências nov/dez/2026 e jan/2027 (tabela acima) |
| 8 | Sem `includeLedger` → `meta.version` 1, sem bloco `ledger` |

## Regressão obrigatória

Presentation v2, wallet v1, calendar v1 (sem flag), invoices v2, cofrinhos v2 — suítes automatizadas verdes.

## Resultado

| Data | Aprovador | Web × API | Apple | Deploy develop |
|------|-----------|-----------|-------|----------------|
| 20 dez 2026 | Titular | 🔶 Parcial [dez/2026](./PHASE5_5_HOMOLOG_PARTIAL_DEC2026.md) → correção status publicada develop | 🔲 | Ver [DEPLOY_HOMOLOG](./PHASE5_5_DEPLOY_HOMOLOG.md) |
| | | 🔲 Re-homolog Nov/Dez/2026 + Jan/2027 (titular, pós-deploy) | | |