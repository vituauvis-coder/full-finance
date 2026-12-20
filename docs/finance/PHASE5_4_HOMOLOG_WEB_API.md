# Fase 5.4 — Homologação autenticada Web × API (Faturas)

**Host:** https://portal-financeiro-develop.up.railway.app  
**Revisão:** *(SHA develop pós-deploy)*  
**Sem valores pessoais neste ficheiro.**

## Procedimento (por competência)

Para cada mês **Nov/2026**, **Dez/2026**, **Jan/2027**:

1. Abrir **Saídas** (faturas / compras cartão) e **Carteira** (limites) com o mesmo `period` e `civilYear`.
2. Com sessão autenticada:
   - `GET /api/finance/invoices/read-only?period=month-N&civilYear=YYYY&throughDay=D`
   - `GET /api/finance/wallet/read-only?...` (KPI fatura e disponível)
   - Opcional: `GET /api/finance/presentation/read-only?...` — `outflows.buckets.invoices` deve bater `bundles`/`bucket` da rota fatiada.

## Matriz de conferência

| Critério | Web | API `invoices/read-only` |
|----------|-----|---------------------------|
| Total por cartão / instituição | Lista fatura Saídas | `bundles[].grossAmount` / `netAmount` |
| Bruto vs líquido (rateio aceito) | Coluna líquida | `purchases[].sharing` |
| Pagamento agregado | Estado fatura | `bundles[].payment` + `aggregateStatus` (parcial só com `invoicePayment` misto) |
| Aberto no mês (carteira) | KPI / facet crédito | `invoiceAmountInPeriod`, `summaryStats.monthInvoices` |
| Compra à vista / parcela | UI parcelas | `installmentIndexInPeriod`, `installments[]` |
| Assinatura | Chip recorrente | `subscriptionOnCard` |
| Fechamento / vencimento | Cadastro cartão | `bundles[].billing`, `dates.due` |
| Limite disponível | Carteira | `availableCredit`, `limit` |
| Estorno | Entradas (não na fatura) | Compra mantém bruto; sem linha de ganho em `purchases` |
| Household | Escopo lista | Mesmo bundle read-only; outsider ≠ titular |

## Resultado

| Competência | Data | Aprovador | Resultado |
|-------------|------|-----------|-----------|
| Nov/2026 | | | 🔲 |
| Dez/2026 | | | 🔲 |
| Jan/2027 | | | 🔲 |

## Notas

- Diferença **bruto − aberto** pode refletir rateio ou regra de caixa, **não** implica `aggregateStatus: partial` sozinha.
- Registre apenas OK / divergência estrutural — sem montantes reais no git.