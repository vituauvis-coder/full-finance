# Fase 5.3 — Matriz de equivalência (Carteira)

**Contrato:** `GET /api/finance/wallet/read-only` v1  
**Motores:** `buildWalletCatalogGroups`, `computeWalletSummaryStats`, `walletDisplayCashBalance`, `computeWalletSaldoThroughCivilDay`, `buildWalletCatalogCashSlices` — todos em `platform/finance-canonical`.

| Indicador / regra | Web (`CarteiraPage`) | API wallet v1 | API presentation (slices) | Apple C.6 remoto | Apple mock |
|-------------------|----------------------|---------------|---------------------------|-----------------|------------|
| Grupos por instituição | `groups` | `presentation.groups[]` | — | ❌ stub | ✅ mock engine |
| `displayCash` por grupo | `walletDisplayCashBalance` | `groups[].displayCash` | — | ❌ | ✅ |
| Facet investimento | não soma no caixa | facet `investment`, `displayCash` exclui | — | ❌ | ✅ |
| Facet cofrinho na conta | ledger cofrinho | facet `cofrinho` + stats mês | cofrinhos API separada | mock local | ✅ |
| Saldo liquidado (até dia) | heatmap Saldo | `accountBalance` | `accountBalance` **iguais** | parcial (resumo) | motor local |
| Caixa disponível Carteira | cards + KPI | `availableCash` | `availableCash` **iguais** | só total stub | mock |
| Faturas mês / limite / uso | KPI topo | `summaryStats.*` | `creditCardDueTotal` parcial | parcial | mock |
| Crédito: limite / fatura | facet `credit` | `facets` em grupo | — | ❌ | ✅ |
| Débito / benefícios | facets `debit`/`food`/… | serializado | — | ❌ | ✅ |
| Pool / reservado | não na lista Carteira | via cofrinho facet + API 5.1 | — | 5.1 | mock |
| Household / titular | bundle scope | mesmo bundle read-only | mesmo | ledgers 5B | demo |
| Competência `month-N` + ano | URL + store | query params | mesmos params | `FinancePeriod` | dez/2026 |
| `throughDay` | dia de corte UI | meta + saldo | idem presentation | calendário | mock |
| Investimentos ≠ caixa | regra `walletCashBalance` | facet `investment`; persistido 5000 → caixa 1000 | slices iguais | **teste 11/11** | — |
| Cofrinho / Pool | aporte sai do caixa; reserva no facet | caixa 800 + `net` 200 = 1000 | regressão 5.1 | **teste 11/11** | — |
| Benefícios | VA/VR spend nas facets; persistido 400 ≠ caixa | `food`/`meal` + `displayCash` 0 mesmo com entrada no mês | slices iguais | adapter usa `displayCash` | — |
| Conta corrente secundária | 0 salvo entrada no mês | `displayCash` persistido se houver crédito na competência, inclusive VR | slices iguais | adapter usa `displayCash` | — |
| Consulta read-only | sem POST | sem mutação DB | smoke HTTP | sem write | — |

## Competências de homolog (checklist)

| Mês | `accountBalance` vs presentation | `groups` count vs web | `summaryStats.monthInvoices` vs web KPI |
|-----|----------------------------------|----------------------|----------------------------------------|
| Nov/2026 | ✅ automatizado (wallet = presentation) | ☐ autenticado | ☐ autenticado |
| Dez/2026 | ✅ automatizado (wallet = presentation) | ☐ autenticado | ☐ autenticado |
| Jan/2027 | ✅ automatizado (wallet = presentation) | ☐ autenticado | ☐ autenticado |

## Regressão obrigatória (não alterar)

- Resumo presentation v2, Entradas/Saídas ledgers, Cofrinhos v2, Calendário v1 — suítes CI existentes devem permanecer verdes.