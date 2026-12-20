# Fase 5.3 — Homologação autenticada Web × API (Carteira)

**Host:** https://portal-financeiro-develop.up.railway.app  
**Revisão homologada:** `a6bfa69`  
**Data:** 20 dez 2026  
**Sem valores pessoais neste ficheiro.**

## Resultado autenticado

Competências **Nov/2026**, **Dez/2026**, **Jan/2027**:

| Critério | Resultado |
|----------|-----------|
| Instituições | 7/7 correspondentes |
| Saldos por instituição, faturas, limites, Cofrinhos | alinhados à web |
| `accountBalance` e `availableCash` vs presentation v2 | idênticos, incluindo detalhe por conta |

Homologação **aprovada** com ressalvas (abaixo). 401 não fez parte deste resultado.

## Ressalvas

### 1. Diferença de R$ 0,01 (arredondamento)

- Novembro: total de faturas vs soma das faturas exibidas.
- Dezembro: total de caixa vs soma do caixa exibido.

Causa: o KPI somava valores ainda não arredondados e só depois aplicava half-up; os cartões já mostravam cada linha com 2 casas.

Tratamento no contrato wallet (sem alterar presentation v2): `summaryStats.monthInvoices` e `limitTotal` passam a ser a soma das facetas de crédito já serializadas. `availableCash.total` permanece o total canônico do presentation v2. A UI Apple deve mostrar os totais do contrato, sem resomar linhas.

### 2. `facetKinds` com `investment` e `debit` sem facetas

Não era dado indisponível nem movimento em falta. O catálogo web acrescenta em `facetKinds` as funções declaradas em `walletFunctions` da instituição, mesmo quando não há faceta serializada (ex.: função marcada sem plástico/conta correspondente no grupo).

Tratamento: no contrato wallet, `facetKinds` passa a listar apenas `kind` presentes em `facets`. Não se inventam montantes.

### 3. Fuso UTC vs America/Recife

O processo Node em Railway resolve `Intl` como UTC. O calendário já fixa `America/Recife`. A Carteira passa a emitir o mesmo fuso civil. Competências `month-N` + `civilYear` não mudam.

### 4. Saldo de instituição de benefício no Apple

Na homologação visual Apple, o cartão de benefício mostrou caixa diferente de zero, enquanto a Carteira web mostrava zero.

Causa: o mapper Apple exibe `groups[].displayCash` do contrato, sem recalcular. `walletDisplayCashBalance` zerava contas secundárias só quando não havia entrada no mês; com crédito de benefício na competência, devolvia o saldo persistido da instituição. Benefício não é `isCashBalanceAccountType`. A web em fuso civil BR podia não contar data só-dia como entrada do mês; a API em UTC contava e serializava o persistido. O Apple não inventou o valor.

Tratamento: o seletor oficial passa a devolver 0 quando a instituição resolvida não é conta de caixa (`isCashBalanceAccountType`). Não se usa o nome da instituição. Conta corrente secundária com entrada no mês, conta principal e `accountBalance` permanecem. VA/VR continuam nas facetas `food`/`meal`.

## Apple

Integração C.6 remota feita após esta homologação. Totais da UI vêm do contrato (`availableCash`, `summaryStats`), sem resomar linhas. Validação final Apple pendente, incluindo o caixa de benefício após a correção do seletor.
