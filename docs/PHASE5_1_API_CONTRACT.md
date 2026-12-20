# API — `GET /api/finance/cofrinhos/read-only` (v2 — 5.1 + 5.1.2)

**Autenticação:** sessão obrigatória (`req.session.userId`); sem fallback de escopo anônimo.  
**Escrita:** proibida (read-only transaction no bundle).  
**Independente** de `GET /api/finance/presentation/read-only` v1/v2.

## Query

| Parâmetro | Obrigatório | Descrição |
|-----------|-------------|-----------|
| `throughYearMonth` | não | `YYYY-MM` (mês 01–12) para saldos/progresso por caixinha (default `9999-12`) |
| `chartYear` | não | Ano civil do gráfico de alocação (default ano atual do servidor) |
| `goalYear` | não | Ano das metas (`cofrinhoBucketGoals`); default = `chartYear` |

Erros `400`: competência inválida, `chartYear`/`goalYear` fora de 1970–2100.  
Erro `401`: sem sessão.

## Semânticas temporais (`meta.semantics`)

| Chave | Significado |
|-------|-------------|
| `hero` | Líquido **todas** as caixinhas até `9999-12` + rendimento registrado **all-time** (paridade `cofrinhoHeroSummary` / hero web) |
| `heroAverageMonthly` | Média de aportes brutos nos meses com movimento (all-time) |
| `buckets` | Líquido até `throughYearMonth` + rendimento registrado com `yearMonth ≤ throughYearMonth` (paridade Apple `bucketBalanceWithYield`) |
| `pool` | Pool não distribuído por competência (FIFO oficial — `cofrinhoPending`) |
| `statementRows` | Extrato all-years + linhas de rendimento (`mergeCofrinhoLedgerWithYield`) |
| `annualChart` | Série civil `chartYear` (`buildCofrinhoAnnualChartSeries`) |
| `tripTotals` | `mergeTripFinanceView` + `tripCofrinhoTotalsFromFinance` (classificação oficial) |

## Resposta (estrutura)

```json
{
  "presentation": {
    "meta": {
      "version": 2,
      "scope": "user-expenses",
      "throughYearMonth": "9999-12",
      "chartYear": 2026,
      "goalYear": 2026,
      "currency": "BRL",
      "semantics": { }
    },
    "summary": {
      "totalContributed": "0.00",
      "totalAccumulated": "0.00",
      "averageMonthlyContribution": "0.00",
      "totalYield": "0.00"
    },
    "pool": {
      "pendingTotal": "0.00",
      "pendingByMonth": [{ "yearMonth": "2026-11", "label": "Nov/2026", "amount": "0.00" }]
    },
    "buckets": [{
      "id": "uuid",
      "name": "string",
      "kind": "string",
      "colorKey": "fuchsia?",
      "userId": "uuid",
      "tripId": "uuid?",
      "grossInflowThroughMonth": "0.00",
      "netContributed": "0.00",
      "registeredYieldAllTime": "0.00",
      "yieldThroughMonth": "0.00",
      "netWithYield": "0.00",
      "progress": {
        "targetAmount": "0.00",
        "deadlineIso": "2027-06-30?",
        "deadlineLabel": "30/06/2027?",
        "progressFraction": 0,
        "remaining": "0.00",
        "averageMonthlyContribution": "0.00",
        "requiredMonthlyPace": "0.00?",
        "monthsUntilDeadline": 12?,
        "goalAchieved": false,
        "deadlineExpired": false
      },
      "linkedAccounts": [{ "accountId": "uuid", "label": "Conta" }]
    }],
    "ledger": {
      "defaultFilters": {
        "periodKind": "all-years",
        "year": 2026,
        "monthIndex": 11,
        "accountId": "",
        "bucketId": ""
      },
      "rows": [{ "id": "", "kind": "in|out", "yearMonth": "", "amount": "0.00", "isYield": false }]
    },
    "yieldHistory": [],
    "annualChart": {
      "year": 2026,
      "buckets": [{ "id": "", "stackKey": "b_uuid", "color": "#hex" }],
      "points": [{ "yearMonth": "2026-01", "monthInflow": "0.00", "cumulative": "0.00" }]
    },
    "trips": [{
      "tripId": "uuid",
      "bucketId": "uuid?",
      "financeLines": [{
        "id": "uuid",
        "ledgerKind": "aporte|gasto_cofrinho",
        "amount": "0.00",
        "tripExpenseId": "uuid?",
        "description": "",
        "date": "YYYY-MM-DD?",
        "source": "finance|payload"
      }],
      "totals": { "aportes": "0.00", "gastosCofrinho": "0.00", "remaining": "0.00" },
      "linkedBucketNetWithYield": "0.00?"
    }]
  },
  "readOnlyMeta": { "readOnly": true }
}
```

Valores monetários: strings `0.00` (duas casas).

## Implementação

| Camada | Módulo |
|--------|--------|
| Builder | `buildCofrinhoReadPresentation` → `platform/finance-canonical/src/frentes/cofrinho/` |
| Params | `cofrinhoReadParams.ts` (`userId` obrigatório) |
| Progresso | `cofrinhoBucketReadProgress.ts` + `@motor/dinheiro/cofrinho-goal-pace.js` |
| Viagens | `cofrinhoTripFinanceRead.ts` + `@motor/viagens/trip-finance-household.js` |
| Runtime | `back/finance-canonical-loader.js` → `platform/dist/finance-canonical/index.mjs` |
| Rota | `back/routes/finance-read-only.routes.js` |
| Dados | `buildFinanceDataPayloadReadOnly(uid)` |
| Escopo despesas | `cofrinhoExpensesForUser` |

## Testes

- `platform/tests/motor/dinheiro/cofrinho-read-presentation.test.js`
- `platform/tests/back/finance-read-only.test.js` (rota + fingerprint DB)

## Deploy (aguardando aprovação)

Ver `docs/PHASE5_1_DEPLOY_HOMOLOG.md`. **Não publicado** em develop/prod nesta etapa.