# Fase 5.4 — Re-homologação estrutural (pós v2 develop)

**Pré-requisito:** deploy develop publicado (ver [PHASE5_4_DEPLOY_HOMOLOG.md](./PHASE5_4_DEPLOY_HOMOLOG.md)).  
**Valores líquidos:** já aprovados em `7c30ec3` — **não repetir** conferência monetária das 14 faturas.  
**Sem PII no git.**

## Gate de contrato (todas as competências)

Com sessão autenticada, para **Nov/2026**, **Dez/2026**, **Jan/2027**:

```http
GET /api/finance/invoices/read-only?period=month-N&civilYear=YYYY&throughDay=D
```

| Verificação | Esperado |
|-------------|----------|
| `presentation.meta.version` | **2** |
| `presentation.meta.semantics` | objeto presente |
| `presentation/bucket/onInvoice` | presente |
| `presentation/bucket/onListPayment` | presente |
| `presentation/bucket/amountFromRoundedLines` | string monetária |

## Ressalva 1 — Status agregado

| Onde | Web | API v2 |
|------|-----|--------|
| Cabeçalho fatura pendente | «Pendente» / equivalente | `bundles[].invoiceStatus` = `pending`, `aggregateStatus` = `pending` |
| Cabeçalho pago | Pago | `paid` |
| Linhas com mix pago+pendente na mesma fatura | Detalhe por compra | `lineSettlementOnInvoice.mixed` = true; **sem** `aggregateStatus: partial` |

**Critério de OK:** nenhum bundle com fatura pendente na web aparece como `partial` na API.

## Ressalva 2 — Progresso enganoso

Cenário típico: **dez/2026**, fatura(s) ainda **pendente(s)** no cabeçalho.

| Campo | Uso na conferência |
|-------|-------------------|
| `bucket.onListPayment.paid.count` | Pode refletir compras «liquidadas» na lista |
| `bucket.onInvoice.pending` | Deve refletir aberto no fechamento da fatura |
| `summaryStats.monthInvoices` | KPI carteira (aberto civil) |

**Critério de OK:** UI Apple **não** deve usar só `onListPayment` como progresso da fatura quando `invoiceStatus` = `pending`.

## Ressalva 3 — Vencimentos (assinaturas)

Exemplos homologados (padrão, não IDs):

| Competência lista | Compra | Conferir |
|-------------------|--------|----------|
| Dez/2026 | Amazon Music | `dates.cardInvoiceDueInCompetence` na competência do cartão; `subscriptionNextCycleDue` pode ser jan/2027 |
| Jan/2027 | Disney+ | `subscriptionNextCycleDue` pode ser fev/2027 |

**Critério de OK:** rótulos web distinguem «vence na fatura deste mês» vs «próximo ciclo» — API expõe campos distintos, não um único `due` ambíguo.

## Ressalva 4 — Arredondamento R$ 0,01

Na aba **Saídas**, comparar:

- Cabeçalho total (soma linhas arredondadas na web)
- `bucket.amountFromRoundedLines`

Paridade com **wallet/presentation** continua em `bucket.amount` (pode diferir 0,01 do cabeçalho web).

**Critério de OK:** |cabeçalho web − amountFromRoundedLines| ≤ 0,01; `bucket.amount` inalterado vs `presentation/read-only` homologado.

## Retrocompatibilidade (amostra)

| Rota | `meta.version` esperado |
|------|-------------------------|
| `presentation/read-only` | 2 (inalterado) |
| `wallet/read-only` | 1 |
| `calendar/read-only` | 1 |
| `cofrinhos/read-only` | 2 |

## Resultado

| Data | Aprovador | Estrutural 1–4 | Libera Apple |
|------|-----------|----------------|--------------|
| 20 dez 2026 | Millena | ✅ (pós `fbd3c57`) | ✅ homolog final 5.4 |

Após OK explícito nesta tabela, autorizar integração Apple (fora deste documento).