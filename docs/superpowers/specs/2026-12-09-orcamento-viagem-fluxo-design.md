# Orçamento de viagem — meta, pago e fluxo mensal

## Problema

O orçamento da viagem responde hoje a uma pergunta só: o teto e o valor integral das despesas. Parte dessas despesas será paga com a renda do mês, inclusive depois da volta. O cofrinho não precisa juntar esse valor. O que já saiu do cofrinho para a viagem continua contando como progresso.

O módulo passa a responder três perguntas, com o visual e o lançamento atuais:

- Quanto podemos gastar? Orçamento.
- Quanto precisamos juntar até viajar? Meta de acumulação.
- Quanto precisamos pagar a cada mês? Fluxo financeiro.

Lançar uma despesa no orçamento continua criando a mesma saída em Finanças. Pago e vencimento são lidos dessa saída. A origem do dinheiro fica na despesa da viagem e não segue a forma de pagamento.

## Contas

- **Orçamento total** = soma dos tetos das categorias. Parcelar não reduz teto.
- **Comprometido** = valor integral de cada despesa, uma vez. Parcela não entra de novo nessa soma.
- **Pago** = o que a saída ligada já quitou. Pix e cartão à vista entram inteiros quando a saída está paga. No parcelado, entra a soma das parcelas com período confirmado em Finanças. Sem saída ligada, o pago é zero.
- **A pagar** = comprometido − pago.
- **Desembolso do mês** = o que vence naquele mês (parcela, Pix ou cartão à vista), quitado e previsto separados.
- **Saldo disponível** = aportes + rendimentos − todas as retiradas do cofrinho.
- **Usado na viagem** = retiradas do cofrinho ligadas a despesas desta viagem. Retirada que não é da viagem não entra aqui.
- **Total acumulado para a meta** = saldo disponível + usado na viagem.
- **Meta de acumulação** = orçamento total − valor com origem externa confirmada. Origem ainda não confirmada permanece coberta pela meta.
- **Falta juntar** = máximo entre zero e (meta de acumulação − total acumulado para a meta).
- **Aporte mensal** = falta juntar ÷ meses em que o aporte ainda fica disponível até o embarque.

O percentual da categoria é o valor integral sobre o teto.

## Origem dos recursos

Cada despesa guarda, no payload da viagem:

- `fundingSource`: `cofrinho`, `renda_mensal` ou `outra`
- `fundingConfirmed`: se o usuário confirmou essa origem
- `installmentFunding`: mapa opcional de vencimento (`AAAA-MM-DD`) para origem, quando as parcelas não têm a mesma origem

Pix que já saiu do cofrinho entra como Cofrinho confirmado. As outras despesas mostram Renda mensal, sem confirmação, e seguem dentro da meta até o usuário confirmar. Trocar Pix por cartão não altera a origem.

Na compra mista, cada parcela tem a própria origem. A meta desconta só as parcelas com origem externa confirmada (`renda_mensal` ou `outra`). A soma das parcelas permanece igual ao valor integral. Parcela sem origem confirmada continua coberta pelo cofrinho.

A saída em Finanças não recebe uma segunda cópia desse valor. `paid_from_cofrinho` na saída continua o que já é hoje: o dinheiro saiu do cofrinho.

## Pago e vencimento

A leitura usa a saída em `financeExpenseId`.

- Parcela quitada: período presente em `cash_out_confirmed_periods` da saída.
- À vista: saída com `is_paid`.
- Sem saída ligada: pago zero; o vencimento exibido é a data do lançamento.

O valor integral segue uma vez no orçamento. Cada parcela entra no fluxo só no mês do vencimento.

## Embarque

O dia em que o aporte do mês fica disponível é o dia do mês mais comum entre os depósitos já feitos. Se dois dias empatarem, vale o dia do depósito mais recente. Sem depósito, é o dia 1.

O mês do embarque entra na divisão do aporte só se a data da viagem for nesse dia ou depois. Se o embarque cair antes, esse mês sai da conta e o que falta se divide pelos meses anteriores. Meses depois da volta continuam no fluxo por causa das parcelas, e não recebem aporte. Sem data de fim, o fluxo segue até a última parcela.

## Telas

A identidade visual, os tetos e o fluxo de lançar, editar e apagar despesa permanecem.

**Tabela de categorias.** A coluna do valor integral se chama Comprometido. O seletor troca a leitura:

- Orçamento total: Comprometido, Pago, A pagar e Teto.
- Fluxo mensal: desembolso do mês escolhido, com o teto ainda visível.

**Gastos da viagem.** Total mantém Pix, cartão à vista e cartão parcelado pelo valor integral. Mensal mostra só o que vence no mês escolhido, com navegação entre os meses, inclusive depois da volta.

**Meta.** O card mostra o orçamento total, a meta de acumulação, o saldo disponível, o usado na viagem e o que falta juntar.

**Fluxo.** Aba analítica no bloco de aportes. Em cada mês, separados: aporte, pagamentos com renda mensal, pagamentos de outra fonte e pagamentos com o cofrinho. O mês do embarque fica em destaque.

O esforço do mês é o aporte daquele mês mais os pagamentos externos confirmados que vencem nele. Se o mês já tem depósito feito, o aporte usado no esforço é o valor depositado. Se ainda não tem, é o aporte previsto. O pagamento com o cofrinho aparece ao lado e não entra nessa soma.

## Onde muda

- Conta: `buildOrcamentoSnapshot` em `front/src/frentes/viagens/components/orcamento/orcamento-model.ts`.
- Ritmo: `forecast` em `motor/viagens/trip-reserve-pace-engine.js`, com a meta ajustada e o corte do embarque.
- Cadastro: origem e confirmação em `ExpenseRow.tsx`. A sincronia com Finanças em `back/trip-finance-sync.js` segue criando a mesma saída.
- Tabela, gastos e meta: os componentes atuais do orçamento passam a ler o snapshot novo.
- Fluxo mensal: aba nova no bloco de aportes.

## Testes

- Meta não cai enquanto a origem externa não está confirmada.
- Origem externa confirmada, no todo ou em parte das parcelas, reduz a meta só nesse valor.
- Pago acompanha a saída ligada e não soma a compra duas vezes.
- Usado na viagem ignora retirada de cofrinho sem despesa da viagem.
- Esforço do mês soma aporte e pagamento externo, e deixa o pagamento do cofrinho de fora.
- Aporte do mês do embarque sai da divisão quando a viagem começa antes do dia em que o dinheiro fica disponível.
