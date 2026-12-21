# Fase 5.6 — Diagnóstico: saldo do gráfico, `/api/dashboard/balance` e reconciliação diário × anual

**Status:** diagnóstico + proposta — **sem alteração de regras, sem deploy, sem Apple** nesta rodada.  
**Homologação parcial:** [PHASE5_6_HOMOLOG_PARTIAL.md](./PHASE5_6_HOMOLOG_PARTIAL.md)

---

## 1. `/api/dashboard/balance` e parâmetros `from` / `to`

### Comportamento atual

| Camada | O que faz |
|--------|-----------|
| **Rota** `GET /api/dashboard/balance` | Exige `from` e `to` (ISO 8601). Passa `uid`, `from`, `to` para `getDashboardBalanceAtPeriodEnd`. |
| **`back/balance-ledger.js`** | `getDashboardBalanceAtPeriodEnd(userId)` aceita **apenas** `userId`. **`from` e `to` são ignorados.** |
| **Implementação** | Sempre `getCurrentBalance` → `computeDisplayedCashBalance(..., asOf = hoje 23:59:59.999)`. |
| **Resposta** | `{ balance, source: 'computed_live' }` — saldo **ao vivo**, não ao fim do intervalo pedido. |

Referências:

```365:385:back/index.js
app.get('/api/dashboard/balance', requireAuth, async (req, res) => {
    // ...
    const r = await getDashboardBalanceAtPeriodEnd(uid, from, to);
```

```72:75:back/balance-ledger.js
export async function getDashboardBalanceAtPeriodEnd(userId) {
    const balance = await getCurrentBalance(userId);
    return { balance, source: 'computed_live' };
}
```

### Como o gráfico web usa isso

1. `useFinancialFluxChart` → `fetchYearBalanceSeries` (`front/.../yearBalanceSeries.ts`).
2. Motor `fetchYearChartBalanceSeries` (`motor/dinheiro/chart-month-balance.js`).
3. Para cada mês civil com `mo.end <= hoje`, chama `fetchBalance(mo.start, mo.end)`.
4. `fetchBalance` = `fetchPeriodBalance` → **`GET /api/dashboard/balance?from=&to=`** (`front/lib/periodBalance.ts`).

Para **todos os meses já encerrados ou o mês corrente**, a API devolve o **mesmo número** (saldo hoje). O motor de projeção só altera meses **estritamente futuros** em relação a `now` (bloco `projected += inc - outMo`).

### Efeito observado na homolog (5/5)

Gráfico web com «Saldo em conta» ativo: série **plana** em 2026. API `flux/read-only?includeBalanceSeries=1` com **`computeWalletSaldoThroughCivilDay`** no fim de cada mês: série **variável**, alinhada a Resumo/Extrato 5.5.

**Causa raiz:** desconexão contrato HTTP (`from`/`to`) × implementação (só “agora”), não divergência entre `chart-month-balance.js` e a API em si.

---

## 2. Regra oficial de saldo (histórico, corrente, projetado)

| Superfície | Fonte canônica (homologada 5.2–5.5) | Eixo temporal |
|------------|--------------------------------------|---------------|
| **Carteira / Resumo** read-only | `computeWalletSaldoThroughCivilDay` + `throughDay` | Dia civil até corte |
| **Calendário / Extrato** `cashSaldo` | Idem + `calendarWalletGains` em meses de planejamento | Dia a dia |
| **API 5.6 `balanceEnd`** | `fetchYearChartBalanceSeries` com callback **`computeWalletSaldoThroughCivilDay`** (fim do mês) | Fim de cada mês civil |
| **Card «Saldo em conta» hoje** | `computeDisplayedCashBalance` asOf hoje | Agora |
| **Gráfico web (série anual)** | `fetchYearChartBalanceSeries` + **`/api/dashboard/balance` (vivo)** | **Incorreto** para histórico |

### Meses passados

- **Oficial:** saldo em conta ao **último dia civil** da competência, movimentos liquidados/projetados conforme `walletSaldoByAccount` (mesma família do extrato).

### Mês corrente

- **Oficial:** saldo ao fim do dia de referência (`throughDay` ou “hoje” nas superfícies com corte).
- **Gráfico web (mês no ano):** ainda usa API “vivo” → igual ao de hoje, não ao fim do mês passado nem ao saldo do dia.

### Meses futuros (planejamento)

- **Oficial (gráfico + API 5.6):** `balanceAtEndOfChartMonth` parte do saldo real até hoje e **projeta** ganhos/saídas (`sumProjectedGainsForCalendarMonth`, `sumOutflowsProjectedForCalendarMonth`) até o fim do mês alvo — **desde que** `fetchBalance` no trecho “real” seja correto.
- Com API quebrada, a **base** da projeção é sempre “saldo hoje”, o que distorce meses futuros encadeados.

**Decisão recomendada para produto:** tratar **`computeWalletSaldoThroughCivilDay` (fim de mês)** + projeção `chart-month-balance` como **verdade** para série anual; card “saldo agora” continua `computeDisplayedCashBalance`.

---

## 3. Proposta de convergência (gráfico web) — sem replicar bug no Apple

### Objetivo

Uma única semântica: **a mesma da API 5.6 `balanceEnd`** e do Extrato homologado.

### Opção recomendada — **A: saldo no cliente com motor canônico (sem `/api/dashboard/balance`)**

O dashboard **já carrega** `gains`, `expenses`, `accounts`, `splitBundle` para o fluxo.

1. Extrair helper compartilhado (já existe na apresentação 5.6): callback `fetchBalance` que chama `computeWalletSaldoThroughCivilDay` + `calendarWalletGains` no fim de `(start,end)`.
2. Em `yearBalanceSeries.ts`, **substituir** `fetchPeriodBalance` por esse callback síncrono/async local (dados em memória).
3. Manter `fetchYearChartBalanceSeries` (projeção futura inalterada).

**Apple (quando autorizado):** consumir **somente** `GET /api/finance/flux/read-only?includeBalanceSeries=1` — **não** implementar chamada a `/api/dashboard/balance` para gráfico.

### Opção B — consertar `/api/dashboard/balance`

Implementar `getDashboardBalanceAtPeriodEnd(userId, from, to)`:

- Carregar inputs (`fetchCashBalanceInputs` ou bundle read-only).
- `asOf = end` (fim do `to`, fim do dia civil Recife se aplicável).
- Retornar saldo com **`computeWalletSaldoThroughCivilDay`** no bundle canônico **ou** provar paridade estrita com `computeDisplayedCashBalance(..., asOf)` na conta principal.

**Risco:** `displayed-cash` vs `walletSaldo` podem diferir em rateio/cofrinho/conta principal; homologação 5.5 escolheu **wallet** para extrato. Preferir **wallet** na rota se o gráfico deve igualar Extrato.

### Opção C — só API 5.6 no web

Trocar toggle «Saldo em conta» para buscar `flux/read-only` (ano) e mapear `series.balanceEnd`. Mais rede, mas zero duplicação de regra.

| Opção | Impacto | Esforço |
|-------|---------|--------|
| **A** | Só front; alinha web ao motor já usado no fluxo local | Baixo |
| **B** | Corrige outros consumidores de `periodBalance` | Médio + testes de regressão API |
| **C** | Paridade garantida com Apple | Latência extra |

**Não fazer no Apple:** série plana por saldo “vivo” repetido.

---

## 4. R$ 13,89 — soma saídas diárias × agregado anual de dezembro

### Motores envolvidos (ambos oficiais no código atual)

| Vista | Função | Agregação de saídas |
|-------|--------|---------------------|
| **Barra anual (dez)** | `buildYearFluxSeries` → `fluxBreakdownForCivilPeriod` | `computeDashboardWalletBuckets` — totais do mês competência **lista Saídas** |
| **Série diária (dez)** | `buildSelectedMonthDailySeries` → `fluxDailyBreakdownInMonth` | Mesmas linhas filtradas por período, mas valor **alocado no dia** via `expenseRowDisplayDate` |

Trecho crítico (`fluxExpenseBreakdown.ts`):

- Mensal: soma todas as linhas do período após `filterExpensesInPeriod`.
- Diário: para cada linha, `due = expenseRowDisplayDate(...)`; **se `due` cai fora do mês civil**, a linha **não entra** na soma diária, mas **continua** no total mensal.

Isso é **intencional para UX do gráfico diário** (eixo = dias do calendário), mas **não garante** `Σ dias === total mês` quando:

- fatura/cartão com competência no mês e **data de exibição** em outro dia/mês;
- parcelas com label de vencimento fora do mês civil;
- rateio com `getExpenseSummaryContributionAmount` no mês mas display date deslocado.

O **R$ 13,89** é compatível com **1 ou poucas linhas** nessa fronteira (não indica, por si só, erro de arredondamento).

### É bug ou semântica?

| Hipótese | Ação |
|----------|------|
| **Semântica aceita** | Documentar em `meta.semanticsDoc`: gráfico diário = distribuição por **data de exibição**; anual = **total competência carteira**. Homolog de fluxo **net/ganhos** permanece válida. |
| **Inconsistência indesejada** | Unificar: p.ex. forçar `Σ fluxDailyBreakdownInMonth === fluxBreakdownForCivilPeriod` com passo de **reconciliação** (ajuste no último dia ou bucket “sem dia”). |

**Recomendação:** antes de mudar regra financeira, rodar **diagnóstico orientado a IDs** (script local, não commitar PII) listando linhas em dez/2026 presentes no mensal e ausentes da soma diária.

---

## 5. Preservação dos indicadores já homologados

| Indicador | Ação proposta |
|-----------|----------------|
| `series.gains`, `expenses.*`, `net` | **Congelar** motores `fluxSeries` / `fluxExpenseBreakdown` / facetas padrão |
| `balanceEnd` API | **Manter** (referência para Apple e web corrigido) |
| Net / balanço | **Não alterar** `balancoFromFluxBreakdown` |
| Correções | Isolar em **saldo** (web/API legada) e, se aprovado, **reconciliação diário** |

---

## 6. Plano de testes (pré-implementação)

### Saldo

| # | Teste | Critério |
|---|--------|----------|
| S1 | Unitário: mock `fetchBalance` distinto por mês em `fetchYearChartBalanceSeries` | Série não constante |
| S2 | `getDashboardBalanceAtPeriodEnd` com `to` em nov/2026 vs dez/2026 vs hoje | Valores distintos quando movimentos entre meses |
| S3 | Paridade: callback wallet ≡ `buildFinanceFluxReadPresentation` `balanceEnd` | Já existe (5.6); manter |
| S4 | Homolog Web × API pós-fix: 5 competências `balanceEnd` | 5/5 |
| S5 | Regressão Extrato/Calendário saldo dia 15 jan/2027 | `test:finance-statement`, calendar 14 |

### `/api/dashboard/balance` (se Opção B)

| # | Teste |
|---|--------|
| B1 | Rota HTTP: `from`/`to` diferentes → `balance` diferentes (fixture PG) |
| B2 | `source` deixa de ser só `computed_live` ou documenta `asOf` |

### Reconciliação dez (R$ 13,89)

| # | Teste |
|---|--------|
| D1 | Motor: fixture sintético com display date fora do mês → delta explícito |
| D2 | Script local `flux-reconcile-daily-month.mjs` (opt-in, stdin/bundle export) → soma diária vs `fluxBreakdownForCivilPeriod` |
| D3 | Homolog titular: confirmar se delta = linhas fatura/parcela esperadas |

### Fluxo (regressão)

`npm run test:finance-flux`, `test:finance-read-only`, `test:finance-statement`, `test:finance-wallet`, `test:finance-invoices`, `test:finance-canonical`, `finance-calendar-read-presentation.test.js`, `flux-expense-breakdown.test.js`.

---

## 7. Latência — decomposição (backend)

### Hoje

| Etapa | Instrumentação |
|-------|----------------|
| Bundle DB | Não logado na rota flux; **mesmo padrão** que calendário (`bundleDbMs`) |
| Motor fluxo | Incluído em `buildFinanceFluxReadPresentation` |
| Saldo opcional | ~`fetchYearChartBalanceSeries` × 12 × custo `computeWalletSaldoThroughCivilDay` |

### Bench sintético (referência, sem PII)

`node platform/scripts/bench-flux-read.mjs` (n despesas 100 / 500 / 2000):

- **Ano sem saldo:** ~1,7–22 ms (só motor fluxo).
- **Ano + saldo:** ~103–1576 ms; overhead ≈ **95%+** do tempo motor.

Em produção develop, espera-se **`bundleDbMs` ≫ `presentationMs`** em contas reais; saldo opcional domina `presentationMs` quando flag ativa.

### Proposta de medição (próxima rodada, sem otimizar)

Adicionar log opt-in `flux-read-only-timing` espelhando calendário:

`bundleDbMs`, `fluxSeriesMs`, `balanceSeriesMs`, `totalMs`, `scope`, `includeBalanceSeries`, `payloadBytes`.

Titular registra na homolog completa (tabela em `PHASE5_6_HOMOLOG_PARTIAL.md`).

---

## 8. Impacto resumido

| Mudança | Superfícies | Risco |
|---------|-------------|-------|
| Opção A web | Gráfico dashboard | Baixo — melhora paridade Extrato |
| Opção B API balance | Gráfico + qualquer `periodBalance` | Médio — validar não-regressão card saldo |
| Reconciliação diário | Só gráfico mensal | Médio — pode mover barras entre dias |
| API 5.6 / Apple | Nenhuma até homolog OK | — |

---

## 9. Aguardando aprovação

Escolher **Opção A, B ou C** para saldo web; decidir se **R$ 13,89** é documentação ou correção de motor. **Não** iniciar integração Apple nem alterar regras até OK explícito.