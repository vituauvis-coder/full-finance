# Fase 5.3 — Plano de homologação (Carteira)

## Pré-requisitos

- Backend develop com rota `wallet/read-only`.
- Sessão autenticada. Resposta **401 não é homologação financeira**.

## Backend automatizado (20 dez 2026)

| Suíte | Resultado |
|-------|-----------|
| `finance-wallet-read-presentation.test.js` | **16/16** (fixtures sintéticas, asserts monetários exactos) |
| `npm run test:finance-canonical` | **51/51** |
| `npm run test:finance-read-only` | **8/8** (wallet + fingerprint inclui a nova rota) |
| `npm run build:finance-canonical` | OK |
| `npm run build:front` | OK |

Cobertura dos testes de motor:

- Benefícios VA/VR nas facets; saldo persistido 400 fora do caixa, inclusive com entrada no mês.
- Conta corrente secundária com crédito VR no mês continua no caixa; instituição `alimentacao` com o mesmo crédito permanece 0. Sem regra por nome.
- Investimento persistido 5000 fora do caixa (`displayCash` 0.00 sem entrada no mês).
- Cofrinho/Pool: aporte 200 sai do caixa (1000→800) e reserva `net` 200 uma vez (património 1000).
- Limite 5000 / fatura pendente 80 / disponível 4920 / uso 1,6%.
- Fatura paga (KPI 0, caixa −100), pendente (KPI 80) e parcela 600/6 = 100.
- Instituição com 2 créditos + 2 débitos.
- Isolamento titular × outsider; household com grupos distintos.
- Paridade `accountBalance` / `availableCash` vs presentation v2 em Nov/2026, Dez/2026, Jan/2027.
- Facet desconhecido lança erro (sem saldo fictício 0,00).

## Web × API autenticada (browser)

Para **Nov/2026**, **Dez/2026**, **Jan/2027**:

1. Abrir `/dinheiro/carteira` com o mesmo `period` / ano.
2. `GET /api/finance/wallet/read-only?period=month-N&civilYear=YYYY&throughDay=D` **com sessão**.
3. Conferir grupos, `displayCash`, facets, `summaryStats`, e totais iguais a `presentation/read-only`.

**Estado (20 dez 2026):** homologação autenticada Web × API **aprovada** em develop `a6bfa69` (Nov/Dez 2026, Jan/2027). Ressalvas tratadas em `38697b7`. Detalhe em [PHASE5_3_HOMOLOG_WEB_API.md](./PHASE5_3_HOMOLOG_WEB_API.md). Sem valores pessoais em git.

## Apple

Integração C.6 remota concluída. **Homologação final aprovada:** após reclassificação da conta benefício na web, Web × API × Apple exibem saldo zerado na instituição (paridade confirmada). Encerramento em [PHASE5_3_CLOSURE.md](./PHASE5_3_CLOSURE.md).

## Critérios de aceite

- [x] Testes automatizados wallet + canonical + read-only.
- [x] 3 competências homologadas Web × API com sessão.
- [x] Apple remoto — paridade carteira (incl. benefício após cadastro web correto).
- [x] Fingerprint: consulta wallet não altera tabelas financeiras.
