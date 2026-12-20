# Fase 5.3 — Carteira e investimentos (diagnóstico)

**Data:** 20 dez 2026  
**Pré-requisito:** Fase 5.2 encerrada (Apple `616eb88`; develop calendar `9735343`).

## Superfícies

| Camada | Artefato |
|--------|----------|
| Web | `/dinheiro/carteira` → `CarteiraPage` + `WalletCardCatalog` |
| Web (heatmap) | `WalletTriPanel` — coberto pela API calendário 5.2 |
| Apple | **C.6** `FinanceWalletScreen` / detalhe instituição (`FinanceWalletScreens.swift`) |
| Canônico parcial | `GET /api/finance/presentation/read-only` → `accountBalance`, `availableCash` |
| Canônico novo (local) | `GET /api/finance/wallet/read-only` v1 |

## Regras mapeadas

| Domínio | Motor / seletor web | Já no canônico | Apple remoto hoje | Apple mock |
|---------|---------------------|----------------|-------------------|------------|
| Agrupamento instituição | `walletInstitutionRows`, `buildWalletCatalogGroups` | **wallet/read-only** `groups[]` | Stubs `availableCash` apenas | `FinanceWalletCatalogMockEngine` |
| Saldo em conta (liquidado) | `computeWalletSaldoThroughCivilDay` | `presentation.accountBalance` | Resumo/Home ✅ | `FinanceWalletDisplayMockEngine.monthFlowSaldo` ≠ web |
| Caixa exibido (Carteira) | `walletDisplayCashBalance` | `presentation.availableCash` + **group.displayCash** | Parcial | Mock completo |
| Investimentos (facet) | facet `investment`, excluídos do caixa total | facets + `displayCash` 0 | **0** no adapter | Mock |
| Cofrinho na conta | `summarizeWalletCofrinhoFromLedger`, facet `cofrinho` | facets + cofrinhos API | `CofrinhoWalletAccountMockEngine` | Mock |
| Pool / reservado | cofrinho motor + Pool pendente | cofrinhos read-only | Mock | Mock |
| Limite / fatura / uso | `creditCardDueAmount`, `computeWalletSummaryStats` | **wallet.summaryStats** + facet `credit` | Parcial (fatura total canônico) | Mock |
| Compartilhamento / household | bundle + splits | presentation ledgers household | Entradas/Saídas ✅ | Escopo demo |
| Competência civil | `walletCatalogMonthIndex`, `month-N` | Query `period` + `civilYear` + `throughDay` | `FinancePeriod` | Mock dez/2026 |

## Lacunas fechadas nesta sessão (backend local)

- Contrato **`/api/finance/wallet/read-only`** v1: grupos, facets serializados, `summaryStats`, `accountBalance` e `availableCash` alinhados aos mesmos builders da web.

## Lacunas remanescentes (integração Apple — aguarda aprovação)

- DTO / mapper / store Swift para `wallet/read-only`.
- Substituir `FinanceCanonicalSummaryAdapter.walletCatalogSummary` na **C.6**.
- Estados loading/erro sem valores fictícios (manter último snapshot ou empty explícito).
- Homolog browser Web × API × Apple (Nov/Dez 2026, Jan/2027).

## Fora de escopo 5.3

- Open Finance, escrita de contas, Fase 5.4 (faturas detalhadas).
- TD-29 próximos compromissos.