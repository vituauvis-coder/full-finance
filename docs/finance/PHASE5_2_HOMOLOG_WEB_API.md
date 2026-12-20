# Fase 5.2 — Homologação Web × API (calendário)

**Host develop:** https://portal-financeiro-develop.up.railway.app  
**Endpoint:** `GET /api/finance/calendar/read-only`  
**Deploy:** `fa36378` em `develop`

Registar resultados em notas **locais** ou ticket — **não** commitar valores monetários reais.

## Sessão

1. Login no portal develop (mesmo utilizador da homologação Fase 4/5.1).
2. Abrir Carteira web → heatmap do mês.
3. Em paralelo (DevTools ou script local autenticado), chamar a API com os **mesmos** `period`, `civilYear`, `throughDay`, `view`, `semantics`, `detailDay`.

## Matriz de comparação (por competência)

Para cada mês (**Nov/2026**, **Dez/2026**, **Jan/2027**):

| # | Superfície web | Query API | Critério |
|---|----------------|-----------|----------|
| 1 | Grade mensal — total entrada/saída por dia | `view=month&semantics=cashFlow` | Igual `month.days[d].totalEntrada/totalSaida` |
| 2 | Intensidade saída (heatmap) | mesmo | `nivelSaida` coerente com web |
| 3 | Ícone/dia com fatura | mesmo | `temFatura` + soma `faturas[]` |
| 4 | Vista 12 meses | `view=year&period=civil-year` | `year.months[mi]` vs grade anual web |
| 5 | Painel do dia (fluxo) | `detailDay=N&semantics=cashFlow` | Contagem e `pending` das linhas |
| 6 | Saldo em conta no dia | `semantics=cashSaldo` + dia | `balanceEnd` vs painel saldo web |
| 7 | Extrato do dia | `semantics=extrato` + `detailDay` | Cofrinho viagem, rateio líquido |
| 8 | Corte `throughDay` | `throughDay=` hoje / último dia | `meta.throughDay` + `cumulativeNetFlow` |
| 9 | Presentation resumo | `GET .../presentation/read-only` (inalterado) | KPIs v1 e ledgers v2 **sem regressão** |
| 10 | Cofrinhos | `GET .../cofrinhos/read-only` (inalterado) | Hero/summary/ledger **sem regressão** |

## Casos de regra (amostragem obrigatória)

Marcar pass/fail sem anotar valores:

- Entrada recebida vs pendente (heatmap inclui previsto; `cashSaldo` não).
- Estorno empréstimo folha (fora de renda no mapa).
- Despesa fixa / recorrência / mensalidade no dia civil correto.
- Parcela cartão vs fatura no vencimento vs pagamento (`cashSaldo`).
- Rateio pendente, aceito, recusado no `dayDetail`.
- Aporte cofrinho e gasto `paidFromCofrinho` (heatmap vs extrato).
- Movimento vinculado a viagem (extrato).
- Transição Dez/2026 → Jan/2027 (carry / primeiro dia do mês).
- TZ documentada: `meta.timeZone` = `America/Recife`.

## Coerência calendário × indicadores homologados

Por competência, confirmar **direção** (não necessariamente mesmo campo JSON):

| Indicador homologado (presentation) | Calendário relacionado |
|------------------------------------|-------------------------|
| `summary` / fluxo mês | Soma dos `netFlow` ou totais do mês no heatmap |
| Entradas ledger | Soma entradas liquidadas em `cashSaldo` no período |
| Saídas buckets | Totais de saída civil vs heatmap (previsto) |
| Saldo carteira | `balanceEnd` no último `throughDay` vs `accountBalance` |

## Repetição e read-only

- 5× a mesma URL calendar → respostas estáveis (estrutura; valores dependem de “hoje”).
- Nenhuma escrita ao navegar calendário web + API (auditoria manual ou fingerprint em ambiente de teste).

## Sign-off

- [x] Nov/2026 (30/30 cashFlow — homolog browser)
- [x] Dez/2026 (31/31)
- [ ] Jan/2027 — **31/31** cashFlow (dias **01** e **15** obrigatórios) — pós-deploy `9735343`
- [ ] cashSaldo / extrato / `view=year` / consultas repetidas estáveis
- [ ] Sem regressão presentation/cofrinhos
- [ ] Aprovado para integração Apple (fase separada)