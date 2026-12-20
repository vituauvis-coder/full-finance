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

Homologação **final aprovada** (20 dez 2026). Ressalvas técnicas 1–3 tratadas; ressalva 4 (Caju) encerrada por reclassificação cadastral na web — Web × API × Apple com saldo zerado na instituição. 401 não fez parte deste resultado.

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

Na homologação visual Apple, o cartão Caju mostrou caixa diferente de zero. A Carteira web e o contrato usam o mesmo seletor `walletDisplayCashBalance`. O mapper Apple só lê `groups[].displayCash`.

Causa revista com o cadastro real: Caju está gravado como `conta_corrente` (função `bank`), não como `alimentacao`/`refeicao`. Há crédito VR na competência, em timestamp `{seconds}` no dia 1 ao meio-dia UTC — o mesmo dia civil em America/Recife. Conta corrente secundária com entrada no mês exibe o saldo persistido. O gate `isCashBalanceAccountType` zera só tipos fora de caixa; não se aplica a esta conta. Não se zera pelo nome Caju.

Tratamento já no seletor: tipos `alimentacao`/`refeicao` ficam fora do caixa mesmo com entrada no mês. A divergência Apple foi resolvida na **web** (classificação correta da conta benefício). Após atualizar o Apple, **web e Apple exibem saldo zerado**, confirmando sincronização sem exceções no motor.

## Apple

Integração C.6 remota concluída. Totais da UI vêm do contrato (`availableCash`, `summaryStats`), sem resomar linhas. **Homologação final aprovada** — paridade carteira incluindo benefício após cadastro web. Ver [PHASE5_3_CLOSURE.md](./PHASE5_3_CLOSURE.md).
