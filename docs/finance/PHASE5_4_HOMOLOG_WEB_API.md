# Fase 5.4 — Homologação autenticada Web × API (Faturas)

**Host:** https://portal-financeiro-develop.up.railway.app  
**Revisão develop (valores aprovados):** `7c30ec3`  
**Revisão develop (ressalvas / contrato v2):** `db11b49`  
**Sem valores pessoais neste ficheiro.**

## Procedimento (por competência)

Para cada mês **Nov/2026**, **Dez/2026**, **Jan/2027**:

1. Abrir **Saídas** (faturas / compras cartão) e **Carteira** (limites) com o mesmo `period` e `civilYear`.
2. Com sessão autenticada:
   - `GET /api/finance/invoices/read-only?period=month-N&civilYear=YYYY&throughDay=D`
   - `GET /api/finance/wallet/read-only?...` (KPI fatura e disponível)
   - Opcional: `GET /api/finance/presentation/read-only?...` — `outflows.buckets.invoices` deve bater `bundles`/`bucket` da rota fatiada.

## Matriz de conferência

| Critério | Web | API `invoices/read-only` v2 |
|----------|-----|-----------------------------|
| Total por cartão / instituição | Lista fatura Saídas | `bundles[].grossAmount` / `netAmount` |
| Cabeçalho fatura | Pago / pendente | `invoiceStatus`, `aggregateStatus` (`paid` \| `pending` apenas) |
| Linhas mistas na mesma fatura | Detalhe por compra | `lineSettlementOnInvoice`, `bucket.onInvoice` |
| Bruto vs líquido (rateio aceito) | Coluna líquida | `purchases[].amounts.*`, `sharing` |
| Progresso lista vs fatura | Saídas / fechamento | `bucket.onListPayment` vs `bucket.onInvoice` |
| Aberto no mês (carteira) | KPI / facet crédito | `invoiceAmountInPeriod`, `summaryStats.monthInvoices` |
| Compra à vista / parcela | UI parcelas | `installmentIndexInPeriod`, `installments[]`, `amounts.purchaseTotal` |
| Assinatura | Chip recorrente | `subscriptionOnCard`, `dates.cardInvoiceDueInCompetence`, `dates.subscriptionNextCycleDue` |
| Cabeçalho total Saídas | Soma linhas arredondadas | `bucket.amountFromRoundedLines` (≠ `bucket.amount` até 0,01) |
| Fechamento / vencimento | Cadastro cartão | `bundles[].billing`, `dates` enriquecidas |
| Limite disponível | Carteira | `availableCredit`, `limit` |
| Estorno | Entradas (não na fatura) | Compra mantém bruto; sem linha de ganho em `purchases` |
| Household | Escopo lista | Mesmo bundle read-only; outsider ≠ titular |

## Resultado

**Homologação parcial (20 dez 2026):** valores **líquidos** das **14 faturas** comparadas (4 + 5 + 5 por competência) **100% coincidentes** com Saídas na web. Aprovados os montantes; ressalvas estruturais tratadas em `invoices/read-only` v2 — ver [PHASE5_4_RESERVATIONS_DIAGNOSIS.md](./PHASE5_4_RESERVATIONS_DIAGNOSIS.md).

| Competência | Data | Aprovador | Valores líquidos | Estrutura (pós-v2) |
|-------------|------|-----------|------------------|---------------------|
| Nov/2026 | 2026-12-20 | Millena | OK (4/4) | develop `dc19a53` — [checklist](./PHASE5_4_REHOMOLOG_STRUCTURAL.md) |
| Dez/2026 | 2026-12-20 | Millena | OK (5/5) | develop `dc19a53` — [checklist](./PHASE5_4_REHOMOLOG_STRUCTURAL.md) |
| Jan/2027 | 2026-12-20 | Millena | OK (5/5) | develop `dc19a53` — [checklist](./PHASE5_4_REHOMOLOG_STRUCTURAL.md) |
| Status fatura (`fbd3c57`) | 2026-12-20 | Millena | ✅ Web × API × Apple | develop `fbd3c57` — [encerramento](./PHASE5_4_CLOSURE.md) |

## Notas

- Diferença **bruto − aberto** reflete rateio ou regra de caixa; **não** define mais `aggregateStatus: partial`.
- Registre apenas OK / divergência estrutural — sem montantes reais no git.