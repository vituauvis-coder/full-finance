# Fase 5.1 — Diagnóstico divergência Cofrinhos (Apple remoto × web)

**Data:** 20 dez 2026  
**Evidência em conta real (não versionar valores):** diferença uniforme no total aportado/acumulado e na caixinha «Longo prazo»; rendimentos alinhados; média mensal divergente.

## Hipótese principal (confirmada por código + teste sintético)

| Camada | Web (`useCofrinhosPageModel`) | Apple (`CofrinhoHomeViewModel`) |
|--------|------------------------------|--------------------------------|
| Despesas no hero | `userExpenses` filtradas por `userId` do perfil | `financeSnapshot.expenses` **sem** filtro por dono |
| Motores KPI | `cofrinhoHeroSummary` + `computeCofrinhoLedgerNetThroughMonth` | `CofrinhoSummaryMockEngine` (mesma fórmula de ledger) |
| Contas no ledger líquido | passa `userAccounts` | **não** passa `accounts` ao motor Swift (resolução de `accountId` em linhas) |

A web só considera movimentos cujo `userId` está vazio ou coincide com o utilizador ativo (`cofrinhoExpenseScope.ts` / hook). O Apple remoto alimenta o motor com o bundle **household** de despesas. Um aporte registrado com outro `userId` na mesma subcategoria/bucket infla o líquido da caixinha no cliente — padrão compatível com delta único repetido no hero e numa caixinha, rendimento inalterado, e média mensal distinta (média usa **aportes brutos** por mês, também sensível ao escopo).

Teste de regressão: `cofrinho-read-presentation.test.js` — «escopo: despesa de outro uid».

## Hipóteses secundárias (investigar na homolog Apple 5.1.2)

| Tema | Verificação |
|------|-------------|
| Dupla contagem pool | Espelho `allocatedExpenseId` vs aplicação — coberto por motores + teste «pool» |
| Tipo C + payload viagem | `paidFromCofrinho` vs `cofrinhoTripPayloadOutflows` — API expõe `trips[].totals` separando aportes / gasto C / remaining |
| Saldo bruto viagem × líquido | `tripCofrinhoTotalsFromFinance` (motor) ≠ saldo de caixinha com rendimento reconciliado |
| Pool FIFO | Já homologado em motores; API read-only expõe `pool.pendingByMonth` |

## Correção prevista (sem Swift nesta subetapa)

1. **Backend oficial:** `GET /api/finance/cofrinhos/read-only` aplica escopo web (`cofrinhoExpensesForUser`).
2. **Apple (subetapa posterior):** consumir API + alinhar filtro local até paridade; passar `accounts` ao portar ledger net.

## Referências

- `Docs/COFRINHO_VIAGEM_TECH.md`, `Docs/C5E_FINANCE_AUDIT.md` (Apple)
- `front/src/frentes/dinheiro/hooks/useCofrinhosPageModel.ts`
- `CofrinhoHomeViewModel.refresh` — `expenses = financeSnapshot?.expenses`