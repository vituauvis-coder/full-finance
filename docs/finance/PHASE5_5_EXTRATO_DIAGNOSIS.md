# Fase 5.5 — Extrato completo (diagnóstico)

**Data:** 20 dez 2026  
**Escopo desta entrega:** diagnóstico Web × API × Apple + matriz + proposta de contrato — **sem implementação backend/Apple** até revisão explícita.  
**Restrições:** sem escrita financeira, sem mock remoto, sem deploy Railway sem aprovação, sem Fase 5.6.

## 1. O que é «Extrato oficial» na web

| Superfície | Componente | Motor |
|------------|------------|--------|
| **Painel Resumo / Carteira** | `DashboardMonthLedger` em `DashboardTriColumn` / `WalletTriPanel` | `buildMonthLedgerItems` / `buildYearLedgerItems` (`monthLedger.ts`) + `enrichLedgerExtratoItems*` (`ledgerExtratoEnrichment.ts`) |
| **Dia selecionado no heatmap** | Mesmo extrato com `scope=day` + `LedgerExtratoDayBalanceLine` | `buildDayDetailItemsTyped` com `{ extrato: true, splitRequests }` |
| **Ano civil** | `civilYearScope` na toolbar | `buildYearLedgerItems` |
| **Saídas (aba)** | Painel «Extrato de saídas» em `SaidasPage` | Lista de despesas + cofrinho viagem (`cofrinhoSaidasExtrato`) — **subconjunto** do extrato geral (sem entradas) |
| **Cofrinhos** | Extrato dedicado cofrinho | `cofrinho-read-only` + ledger cofrinho — **domínio paralelo**, citado no extrato geral via flags |

### Comportamentos web não negociáveis

- **Cronologia:** dias 1…N no mês (`ledgerMonthDayNumbers`); futuro = mês inteiro planejado; passado/corrente cortado por `throughDay` civil.
- **Agrupamento:** linhas por dia civil; cabeçalhos de saldo do dia (`LedgerExtratoDayBalanceLine`); ordenação `compareExtratoLedgerItems`.
- **Saldo acumulado:** carry do mês anterior (`buildMonthCarryLedgerItem`); saldo por dia alinhado a fluxo carteira (`walletMonthFlowSaldo`).
- **Filtros UI:** `LedgerBucketFilter` (fixa / extra / fatura / …), «só pendências», recorte dia vs mês — **apresentação cliente**; lista base vem do motor enriquecido.
- **Ações:** confirmar cash-out, abrir detalhe despesa/entrada — **escrita fora de 5.5**; API read-only expõe metadados (`cashOutConfirm`, `pending`, flags).

### Motores centrais (fonte única)

- `motor/dinheiro/cash-heatmap.js` — `buildDayDetailItems`, mapas mensais/anuais.
- `platform/.../cashHeatmap.ts` — `buildDayDetailItemsTyped`, flags `extrato` / `cashSaldo`.
- `platform/.../monthLedger.ts` — lista extrato mês/ano.
- `platform/.../ledgerExtratoEnrichment.ts` — confirmação, rateio pendente, batch fatura, estorno expectativa.
- `platform/.../ledgerItemVisual.ts` — buckets visuais (fixa, recorrente, fatura, …).
- Pagamento / due: `expenseRowCashOut.ts`, `credit-installments.js`, `ledgerInvoiceCashOut.ts`.

Testes de referência: `cash-heatmap.test.js`, `finance-calendar-read-presentation.test.js` (extrato no `dayDetail`), `card-invoice-ledger.test.js`, equivalence 5A.2.

## 2. Apple (Figma e implementação)

| Tela Figma / rota | Implementação hoje | Fonte dados remoto |
|-------------------|-------------------|-------------------|
| **Resumo → Extrato** (`FinanceOverviewRoute.statement`) | `FinanceStatementScreen` | **`FinanceSummaryMockEngine.statement`** — proibido em remoto (TD-05) |
| **Calendário → segmento Extrato** | `FinanceCalendarScreen` + `semantics=extrato` | **`calendar/read-only`** integrado (5.2) — **só** heatmap + `dayDetail` de **um** dia |
| **Carteira → Extrato da conta** | Link / embed parcial | Não consolidado no extrato geral |
| **Cofrinhos → Extrato** | `CofrinhoStatementView` | **`cofrinhos/read-only`** ✅ 5.1 |
| **Saídas → Extrato** | Aba texto «Extrato» | Ledgers canônicos / mock misto |

**Conclusão Apple:** UI aprovada no Figma (**Resumo 04.7 / lista extrato**, calendário com modo Extrato) existe; **lista extrato mensal/histórica completa** ainda não consome API — gap principal da 5.5.

## 3. Contratos read-only existentes

| Rota | Versão | O que entrega | Cobertura extrato |
|------|--------|---------------|-------------------|
| `presentation/read-only` | 2 | Ledgers Saídas/Entradas por bucket | Linhas com payment, **sem** lista diária agrupada nem saldo/dia |
| `wallet/read-only` | 1 | Saldos, facets, faturas abertas | KPIs, não extrato linha a linha |
| `calendar/read-only` | 1 | `month`/`year` map + **`dayDetail`** opcional | **Parcial:** `semantics=extrato` usa mesmo `buildDayDetailItemsTyped` que a web; **não** serializa `buildMonthLedgerItems` nem enrichment |
| `invoices/read-only` | 2 | Faturas e compras | Detalhe fatura (5.4), não substitui extrato geral |
| `cofrinhos/read-only` | 2 | Ledger cofrinho | Subdomínio |
| `core/read-only` | — | Bundle bruto | Reimplementação em Swift **vedada** |

### Avaliação: novo endpoint vs reutilizar

| Opção | Prós | Contras |
|-------|------|---------|
| **A. Estender `calendar/read-only` v2** | Já tem `semantics=extrato`, TZ, gains wallet, testes 14/14; Apple já tem store calendário | Payload mensal pode ficar grande; mistura heatmap + lista longa |
| **B. Novo `statement/read-only` v1** | Contrato focado (`ledger`, `dayGroups`, `carry`); versionamento independente | Duplica query params e parte da serialização |
| **C. Inflar `presentation` v3** | Um bundle só | **Rejeitado** — TD-08, acoplamento, homolog 5.4 congelada |

**Recomendação:** **Opção A** como primeira entrega (menor superfície de deploy), com bloco opcional `ledger` ativado por `includeLedger=1` + `ledgerScope=month|year|day` + reutilizar builders `monthLedger` + `enrichLedgerExtratoItems` no canônico. Se o payload homologado exceder limites, fatiar para **B** sem mudar motores.

Ver [PHASE5_5_EXTRATO_API_PROPOSAL.md](./PHASE5_5_EXTRATO_API_PROPOSAL.md).

## 4. Lacunas prioritárias (vs cobertura funcional pedida)

| Área | Web | API hoje | Apple remoto |
|------|-----|----------|--------------|
| Lista mês/ano agrupada | ✅ | ❌ | ❌ (mock) |
| Saldo acumulado / dia | ✅ | ⚠️ só `cashSaldo` no mapa | parcial calendário |
| Entradas fixas/extras + saídas fixas/recorrentes/extras | ✅ buckets visuais | ❌ na lista extrato | mock |
| Faturas consolidadas + drill-down | ✅ + invoices 5.4 | invoices v2 | invoices v2 |
| Parcelas / assinaturas | ✅ | dayDetail + invoices | parcial |
| Estornos ≠ renda | ✅ `gainCountsAsIncome` / flags | dayDetail flags | 🔲 |
| Rateios enviados/recebidos/pendentes | ✅ enrichment | parcial flags no dayDetail | 🔲 |
| Cofrinho / Pool / viagem | ✅ `includeCofrinhoOutflows` | extrato semantics no dia | cofrinho API separada |
| Previsto vs liquidado | ✅ pending + cashSaldo view | `cashFlow` vs `cashSaldo` vs `extrato` | calendário 3 modos |
| Household | bundle RO | ✅ | TD-06 em Home, endpoints RO ok |
| Busca / filtros | UI web | **fora do contrato** (cliente) | UI Figma preservada |

## 5. Consistência financeira (invariantes 5.5)

- Mesmo `FinanceData` read-only do loader que alimenta presentation, wallet, calendar, invoices, cofrinhos.
- **Sem** segunda soma de saída: extrato lista **eventos de exibição** já deduplicados em `buildDayDetailItems` (fatura, cofrinho viagem, rateio líquido).
- Diferenças legítimas: `cashFlow` (heatmap) ≠ `cashSaldo` (liquidado conta) ≠ `extrato` (visão completa com cofrinho viagem) — três `semantics` já homologadas em 5.2.
- Status de fatura alinhado pós-`fbd3c57` — extrato e cabeçalho usam `expenseDueInListPeriod` + cashOut.

## 6. Entregas desta fase (estado)

| Entregável | Arquivo | Estado |
|------------|---------|--------|
| Diagnóstico | este documento | ✅ |
| Matriz | [PHASE5_5_EQUIVALENCE_MATRIX.md](./PHASE5_5_EQUIVALENCE_MATRIX.md) | ✅ |
| Proposta API | [PHASE5_5_EXTRATO_API_PROPOSAL.md](./PHASE5_5_EXTRATO_API_PROPOSAL.md) | ✅ |
| Backend local | [PHASE5_5_IMPLEMENTATION.md](./PHASE5_5_IMPLEMENTATION.md) | ✅ aguarda revisão |
| Testes | `npm run test:finance-statement` + regressão | ✅ |
| Apple | — | 🔲 após homolog backend |

## 7. Referências cruzadas

- Calendário 5.2: `Docs/PHASE5_2_CALENDAR_DIAGNOSIS.md` (Apple)
- Ownership: `Docs/BUSINESS_RULES_OWNERSHIP.md` — extrato como endpoint fatiado
- Faturas 5.4 encerrada: [PHASE5_4_CLOSURE.md](./PHASE5_4_CLOSURE.md)