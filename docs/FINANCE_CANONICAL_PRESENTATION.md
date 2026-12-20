# Contrato financeiro canônico — Fase A (Sprint 04.4B.2)

**Worktree:** `finance-core-read-only`  
**Branch:** `feat/finance-canonical-presentation` (a partir de `origin/develop`)  
**Versão do contrato:** `meta.version = 2` — ver extensão **04.4B.5A** em [`FINANCE_CANONICAL_PRESENTATION_V2.md`](./FINANCE_CANONICAL_PRESENTATION_V2.md) (campos v1 preservados).  
**Endpoint (isolado, não publicado em Railway nesta etapa):**  
`GET /api/finance/presentation/read-only?period=month-12&civilYear=2026&throughDay=`

Resposta: `{ presentation, readOnlyMeta }` — mesma autenticação e bundle read-only de `GET /api/data/core/read-only`. Transação somente leitura; nenhuma materialização ou reparo de dados.

---

## 1. Mapa das funções originais reaproveitadas

| Indicador canônico | Função(ões) web existentes | Módulo |
|--------------------|---------------------------|--------|
| `income.total` | `gainsWithSyntheticExpectedSplits` → `gainCountsAsIncome` + `gainMatchesDashboardFacet` (soma manual espelhando dashboard) | `syntheticSplitGains`, `gainIncome`, `dashboardExpenseFacets` |
| `income.fixed` / `income.extra` | `filterGainsInPeriod` + `aggregateGainTotals` | `gainSummaryStats` |
| `income.total.received` / `pending` | `aggregateGainTotals` (paid/unpaid) | `gainSummaryStats` |
| `outflows.summaryTotal` | `computeMonthWalletFlowTotals` → `totalExpensesMatchingSaidasList` | `monthWalletFlow`, `expensePeriodListTotal` |
| `outflows.ledgerMainTotal` | `filterExpensesInPeriod` → `filterCofrinhoSaidasListRows` → excluir `expenseIsMarkedCofrinho` → `aggregateExpenseTotals` | `cofrinhoInflowEvents`, `expenseLedgerBuckets`, `expenseSummaryStats` |
| `outflows.buckets.*` | `computeDashboardWalletBuckets` + `acceptedOutgoingSplits` | `dashboardWalletBuckets`, `splitRequestsForBalance` |
| `outflows.mandatoryOut` / `discretionaryOut` | `computeMonthWalletFlowTotals` | `monthWalletFlow` |
| `balance` | `balancoFromIncomeAndMandatory(renda, mandatoryOut)` — **fórmula inalterada** | `monthWalletFlow` |
| `accountBalance.*` | `computeWalletSaldoThroughCivilDay`, `computeWalletSaldoByAccount` | `walletSaldoByAccount` |
| `availableCash.*` | `isCashBalanceAccountType` + `walletAccountCashBalance` + `cashBalanceAccountForDisplay` | `accounts`, `walletCashBalance`, motor wallet |
| Âncora de paridade UI | `computeDashboardMetrics` (invocado; não expõe JSON próprio na Fase A) | `dashboardMetrics` |
| Valores monetários JSON | `canonicalMoneyAmount` / `roundMoneyHalfUp` (meio-centavo, 2 casas) | `canonicalMoney.ts` |

**Implementação única:** `front/src/frentes/presentation/financeCanonicalPresentation.ts`  
**Loader Node:** `back/finance-canonical-loader.js` (import dinâmico TS + hook de resolução de módulos)

Não há terceiro motor: o builder apenas compõe seletores já usados pelo dashboard e pela aba Saídas.

---

## 2. Contrato JSON (schema implementado)

```json
{
  "meta": {
    "version": 1,
    "period": "month-12",
    "civilYear": 2026,
    "monthIndex": 11,
    "throughDay": 20,
    "currency": "BRL",
    "asOfInstant": "2026-12-20T15:00:00.000Z",
    "bundleScope": "authenticated_household_finance_data",
    "semantics": { "...": "texto legível por indicador" }
  },
  "income": {
    "total": { "amount": "3700.00", "received": "3700.00", "pending": "0.00" },
    "fixed": { "amount": "3700.00" },
    "extra": { "amount": "0.00" },
    "counts": { "received": 2, "pending": 0 }
  },
  "outflows": {
    "summaryTotal": { "amount": "7314.72" },
    "ledgerMainTotal": { "amount": "6314.71" },
    "buckets": {
      "fixed": { "amount": "…", "count": 0 },
      "invoices": { "amount": "…", "count": 0 },
      "extras": { "amount": "…", "count": 0 },
      "cofrinhos": { "amount": "1000.00", "count": 1 }
    },
    "mandatoryOut": { "amount": "…" },
    "discretionaryOut": { "amount": "…" }
  },
  "balance": { "amount": "…" },
  "accountBalance": {
    "throughDay": 20,
    "total": { "amount": "…" },
    "byAccount": [{ "accountId": "…", "label": "…", "amount": "…" }]
  },
  "availableCash": {
    "total": { "amount": "…" },
    "byAccount": [{ "accountId": "…", "label": "…", "amount": "…" }]
  }
}
```

### Semântica explícita (correções 04.4B.2)

| Campo | Competência / escopo | Significado |
|-------|----------------------|-------------|
| `period` + `civilYear` | Mês civil do filtro (`month-N`) | Mesmo seletor de período da web |
| `throughDay` | Corte por dia civil no mês | Saldo em conta; default = hoje se mês corrente, fim do mês se passado/futuro |
| `bundleScope` | Household autenticado | **Não** força recorte pessoal global; regras por indicador vêm dos seletores |
| `outflows.summaryTotal` | Resumo / fluxo do mês | Inclui aportes em Cofrinhos (`totalExpensesMatchingSaidasList`) |
| `outflows.ledgerMainTotal` | Card principal da aba Saídas | Lista filtrada **sem** linhas `expenseIsMarkedCofrinho` (diferença intencional vs Resumo) |
| `balance` | Mesmo mês | Entradas − obrigatório (fixas + faturas); **não** subtrai extras nem cofrinhos |
| `availableCash` | Posição atual (`now`) | Só tipos `isCashBalanceAccountType` (exclui benefício, investimento, cofrinho-conta) |
| `accountBalance` | Extrato liquidado até `throughDay` | Por instituição de exibição (`cashBalanceAccountForDisplay`) |

Valores observados em dez/2026 na auditoria (ex.: Resumo 7.314,72 vs lista 6.314,71, cofrinhos 1.000,00) são referência de homologação **fora do repositório**, nunca constantes em código.

---

## 3. Matriz de paridade (seletores × canônico × teste)

| Cenário obrigatório | Seletor original | Campo canônico | Teste (`finance-canonical-presentation.test.js`) |
|---------------------|------------------|----------------|---------------------------------------------------|
| Salário + VR fixos | `isGainFixedCategory` / `aggregateGainTotals` | `income.fixed` | `renda: estorno de rateio…` |
| Estorno de compartilhamento | `isSplitReimbursementGain` / `gainCountsAsIncome` | excluído de `income.total` | idem |
| Expectativa de estorno | descrição + `__syntheticExpectedSplit` | excluído de `income.total` | idem |
| Empréstimo em folha (estorno) | `gain-payroll-loan` (não é `gainCountsAsIncome` false) | incluído em `income.total` | `exceção: estorno de empréstimo…` |
| Despesa recorrente mês anterior | projeção em `filterExpensesInPeriod` / buckets | `outflows.buckets.fixed` | `despesa recorrente mensal…` |
| Mensalidades / faturas cartão | `computeDashboardWalletBuckets` | `buckets.invoices`, `mandatoryOut` | `balanço = entradas…` |
| Compras parceladas | parcela no mês civil | `buckets.invoices` | `compra parcelada 12×…` |
| Rateio aceito FULL | `aggregateExpenseTotals` + splits aceitos | `ledgerMainTotal` | `rateio aceito FULL…` |
| Rateio pendente | splits não liquidados | total bruto | `rateio pendente…` |
| Resumo vs lista Saídas | `totalOut` vs lista sem cofrinho | `summaryTotal` vs `ledgerMainTotal` | `paridade: saídas resumo…` |
| Arredondamento cofrinhos | tolerância 0,02 BRL | reference check | `arredondamento: resumo − lista…` |
| Conta benefício | `isCashBalanceAccountType` | `availableCash` | `conta benefício…` |
| Investimento / cofrinho-conta | idem | excluídos de `availableCash` | `investimento e reservado…` |
| Pagas / pendentes (entradas) | `aggregateGainTotals` | `income.total.received/pending` | `entradas pagas e pendentes…` |
| Balanço | `balancoFromIncomeAndMandatory` | `balance` | `balanço = entradas…` |
| Faturas parcialmente pagas, Pool viagem, isolamento patrimonial por titular | seletores existentes | *(Fase A parcial)* | **pendente** — fixtures sintéticos adicionais na próxima iteração |

Helper de paridade interno: `buildFinanceCanonicalPresentationReferenceChecks()` valida coerência entre `summaryTotal`, buckets, cofrinhos e balanço.

---

## 4. Resultados dos testes

```bash
cd ~/full-finance/.worktrees/finance-core-read-only
node --import file://$PWD/platform/scripts/register-front-ts-hook.mjs \
  --experimental-strip-types \
  --test platform/tests/motor/dinheiro/finance-canonical-presentation.test.js
```

**Última execução (04.4B.2):** 12 testes, 12 pass, 0 fail.

O servidor local exige `--experimental-strip-types` (via `platform/scripts/run-with-pg-tools.mjs` ou `NODE_OPTIONS`) para importar `.ts` do front no processo do back.

---

## 5. Impacto e riscos para a web

| Área | Impacto |
|------|---------|
| Dashboard / Saídas (UI) | **Nenhum** nesta fase — nenhum componente foi alterado para consumir a nova rota |
| Bundle read-only | **Nenhum** — mesmo `buildFinanceDataPayloadReadOnly` |
| Performance | Rota adicional recalcula métricas já computadas no cliente; custo CPU por request até cache futuro |
| Risco de divergência | `ledgerMainTotal` documenta explicitamente exclusão de `expenseIsMarkedCofrinho`; o card `expenseSummary.total` na página Saídas ainda usa `aggregateExpenseTotals` sobre `filtered` — alinhar UI ao contrato é etapa posterior, não bug assumido sem homologação |
| TypeScript no Node | Dependência de strip-types + hook de aliases `@motor/*` / imports sem extensão — exigência operacional no deploy |
| Manutenção | Centralização reduz drift multiplataforma; mudanças em seletores web afetam Apple automaticamente quando integrado |

---

## 6. Limitações (Fase A)

- Indicadores fora do payload: dívidas, planejamento, viagens detalhadas, notificações.
- Faturas `partial`, cofrinho Pool, rendimentos de viagem, mensalidades complexas e isolamento por titular em KPIs pessoais: cobertura de teste **parcial**; homologação com snapshot real ainda necessária.
- `computeDashboardMetrics` é chamado como âncora mas o JSON canônico não expõe todos os campos do dashboard (projeção, variação MoM, etc.).
- Sem cache, ETag ou versionamento de schema além de `meta.version`.
- Frontend web não migrado; Apple ainda usa motores locais para apresentação.

---

## 7. Plano de integração Apple e homologação

1. **Aprovação** desta Fase A e publicação controlada do back em `develop` Railway.
2. **Cliente:** novo método em `FinanceRemoteClient` para `GET /api/finance/presentation/read-only` (sem alterar telas na primeira PR).
3. **Camada de domínio Apple:** mapear DTO → modelos de leitura; manter motores mock para previews/tests.
4. **Substituição progressiva:** Resumo → entradas/saídas/balanço; depois saldo em conta e caixa disponível.
5. **Homologação:** script ou harness comparando resposta canônica vs valores anotados em `WEB_APPLE_PARITY_HOMOLOG_LOCAL.md` (gitignored), incluindo delta Resumo/lista/cofrinhos e arredondamento.
6. **Rollback Apple:** feature flag ou fallback ao motor local se schema/version mismatch.

---

## 8. Plano de deploy e rollback (backend)

| Passo | Ação |
|-------|------|
| Pré-deploy | Merge na branch `develop` após review; `npm test` incluindo suíte canônica; `npm run build` |
| Deploy | Railway `develop` — mesma revisão que hoje carrega rotas read-only + rota nova |
| Verificação | Sessão autenticada → `GET /api/finance/presentation/read-only?period=month-12&civilYear=2026` → JSON válido + `meta.version` |
| Rollback | Republicar revisão anterior de `develop` (sem migrations nesta entrega) |
| NODE | Garantir `NODE_OPTIONS` com `--experimental-strip-types` e hook no start command Railway (ou empacotar build pré-compilado em fase futura) |

**Deploy develop:** revisão atual `9a1c052` (04.4B.2.2); rollback `eb14e7e`. Competência externa `month-1…12`; `meta.civilMonth` + `monthIndex`. `availableCash` = catálogo Carteira (`walletCatalogCashSlices`).

---

## Referências

- Diagnóstico Apple: `MeuMundoApple/Docs/SPRINT04_4B1_DIAGNOSIS.md`
- Bundle read-only: `docs/FINANCE_CORE_READ_ONLY.md`
- Progresso sprint: `MeuMundoApple/Docs/SPRINT04_PROGRESS.md` (etapa 04.4B.2)