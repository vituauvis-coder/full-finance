# Fase 5.4 — Diagnóstico das ressalvas (homologação Web × API)

**Revisão homologada (valores):** `7c30ec3` (develop Railway)  
**Correção contratual:** `invoices/read-only` **v2** (presentation v2 inalterado)  
**Sem montantes ou titulares neste ficheiro.**

## 1. Status agregado `partial` vs web «pendente»

| Camada | Comportamento v1 (ressalva) | Causa |
|--------|------------------------------|--------|
| Web | Cabeçalho da fatura: pago ou pendente (`bundle.payment` / linha agregada) | Motor de apresentação v2 |
| API v1 | `aggregateStatus: partial` quando **linhas** tinham mix de `invoicePayment` | Campo reutilizava semântica de *linha*, não de *fatura* |

**Não é bug monetário:** líquidos e abertos já batiam; só o rótulo agregado confundia Apple com «fatura parcialmente paga».

**v2:** `invoiceStatus` e `aggregateStatus` espelham o cabeçalho: apenas `paid` \| `pending`. Mistura de linhas exposta em `lineSettlementOnInvoice` (`paidCount`, `pendingCount`, `mixed`).

**Apple:** usar `invoiceStatus` (ou `payment` do bundle) para chip de fatura; `lineSettlementOnInvoice.mixed` ou `bucket.onInvoice` para detalhe de liquidação por compra.

---

## 2. Progresso `bucket.paid` 27/27 com faturas pendentes

| Faceta | Critério | Uso |
|--------|----------|-----|
| `bucket.onListPayment` | `listPayment.isPaid` (lista Saídas / liquidação exibida) | Pode contar compras «pagas» na UI enquanto o **vencimento da fatura** ainda está em aberto |
| `bucket.onInvoice` | `invoicePayment.isPaid` (o que compõe o fechamento da fatura selecionada) | Alinhado ao fechamento do cartão na competência |
| `summaryStats.monthInvoices` / KPI carteira | Aberto civil do mês | Paridade wallet homologada |

**Causa:** um único `bucket.paid` misturava semânticas. Dez/2026 mostrava progresso «tudo pago» na lista sem refletir faturas pendentes no cabeçalho.

**v2:** `bucket.onInvoice` vs `bucket.onListPayment` separados; não inferir progresso da fatura só de `onListPayment`.

**Apple:** barra de progresso da **fatura** → `bucket.onInvoice` ou contagens em `lineSettlementOnInvoice`; evitar `bucket.onListPayment` isolado quando o cabeçalho estiver `pending`.

---

## 3. Assinaturas — competência vs `dates.due`

Padrão observado na homologação:

- Compra Amazon Music na **competência dezembro** com `dates.due` em **janeiro** (próximo ciclo / próximo vencimento civil da assinatura).
- Disney+ na **competência janeiro** com `dates.due` em **fevereiro**.

**Causa:** a API expunha um único `dates.due` sem distinguir:

1. **Vencimento da fatura do cartão nesta competência** (`cardInvoiceDueInCompetence` — fechamento civil do cartão).
2. **Vencimento da ocorrência na lista** (`periodParcelDue` / `listDisplay` — motores `expenseListDisplayDueDate` / `expenseListDisplayLabelDate`).
3. **Próximo ciclo da assinatura** (`subscriptionNextCycleDue` — pode cair no mês seguinte à competência da compra).

**Não é deslocamento de valor:** a compra entra na fatura correta; a data mostrada na linha pode ser a do próximo ciclo recorrente.

**Apple:** rótulo «vence na fatura» → `dates.cardInvoiceDueInCompetence`; «próxima cobrança» → `dates.subscriptionNextCycleDue`; coluna Saídas → `dates.listDisplay` / `periodParcelDue`.

---

## 4. Arredondamento R$ 0,01 (cabeçalho Saídas vs soma das linhas)

**Causa (mesma família que carteira 5.3):** o total agregado (`bucket.amount`) segue a soma v2 do motor de apresentação; o cabeçalho da aba Saídas na web soma **linhas já arredondadas** em meio-up por compra/parcela.

**Não alterar totais homologados:** `bucket.amount` permanece paritário com `presentation/read-only` → `outflows.buckets.invoices.amount` e KPI wallet.

**v2:** `bucket.amountFromRoundedLines` documenta a soma pós-arredondamento por linha — usar na UI Apple para paridade com o cabeçalho web; manter `bucket.amount` para encadeamento com presentation/wallet.

---

## Parcelas — contrato explícito (v2)

Por compra em `purchases[]`:

| Campo | Significado |
|-------|-------------|
| `amounts.billedGross` | Bruto rateado na fatura (antes de aceites de rateio) |
| `amounts.billedNet` | Líquido após rateio na competência |
| `amounts.purchaseTotal` | Valor total da compra (todas as parcelas / base) |
| `installmentIndexInPeriod` | Índice da parcela que cai neste mês civil |
| `installmentCountEffective` | Total de parcelas da série |
| `installments[]` | Cronograma completo com `index`, `total`, `due`, `amount`, `payment` |
| `sharing` | `grossAmount` / `netAmount` do rateio quando aplicável |

Sem regras por instituição ou descrição; tudo via motores canônicos existentes.

---

## Escopo não alterado nesta entrega

- `GET /api/finance/presentation/read-only` v2 (homologado) — inalterado.
- Escrita financeira, produção, Fase 5.5 — fora de escopo.
- Integração Apple — aguarda OK pós-deploy develop com v2.