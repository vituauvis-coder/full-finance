# Fase 5.5 — Homologação parcial (develop `b16038b`)

**Data:** 20 dez 2026  
**Escopo homologado:** extrato **dezembro/2026** (autenticado Web × API).  
**Sem dados pessoais neste documento.**

## Resultado

| Critério | Resultado |
|----------|-----------|
| Lançamentos × títulos/valores | **29/29** |
| Saldos diários (`cashSaldo` × `dayBalances`) | **12/12** |
| Identificadores únicos | **29/29** |
| Status previsto × liquidado (despesas fixas) | **20/29** — **9 divergências** |

## Diagnóstico (9 fixas)

| Sintoma na API | Web (extrato) |
|----------------|---------------|
| `status: "Pendente"`, `pending: true`, `liquidated: false` | Despesa **paga** (coluna ✓ / linha liquidada) |
| `cashOutPaySlot: "done"` | Alinhado à web na coluna de pagamento |

**Causa raiz:** o motor `enrichLedgerExtratoItems` marcava `pending` / `Pendente` a partir do heatmap (`isPaid === false` em séries fixas/recorrentes) e do fluxo de confirmação de cash-out, mas **não ressincronizava** `pending` e `status` depois de `resolveLedgerCashOutPaySlot` com os seletores oficiais `expenseRowAppearsPaid` e `expenseSettledInCashAccount` (mesma família usada na coluna ✓ do `DashboardMonthLedger`).

`serializeLine` derivava `liquidated` só de `pending` + `status`, amplificando o desvio.

**Correção:** `applyOfficialLedgerPaymentPresentation` após cálculo do `cashOutPaySlot`; `liquidated` no serializer exclui pendências explícitas e cofrinho/rateio/estorno.

## Pendente de homologação autenticada

- **Novembro/2026** — timeout na navegação  
- **Janeiro/2027** — timeout na navegação  

## Deploy

**Sem novo push Railway** até aprovação pós-correção + re-homologação.