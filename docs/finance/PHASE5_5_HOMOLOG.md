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

| Competência | Web × API | Notas |
|-------------|-----------|--------|
| **Dez/2026** | ✅ Aprovado | [Re-homolog](./PHASE5_5_HOMOLOG_REAUTH_DEC2026.md) — 29/29, 12/12 saldos, 9/9 fixas |
| **Jan/2027** | ✅ Aprovado | 12/12, 7/7 saldos, entrada prevista pendente OK |
| **Nov/2026** | ✅ Aprovado | 49/49 lançamentos, 20/20 saldos — [homolog final](./PHASE5_5_HOMOLOG_FINAL.md) |

Deploy develop: **`05eeaaa`** (motor **`9abe354`**) · rollback `4c6f292` · Homolog final titular: [PHASE5_5_HOMOLOG_FINAL.md](./PHASE5_5_HOMOLOG_FINAL.md) · **Apple 5.5 autorizado** · escrita / 5.6 / produção: **bloqueados** até homolog Apple titular.