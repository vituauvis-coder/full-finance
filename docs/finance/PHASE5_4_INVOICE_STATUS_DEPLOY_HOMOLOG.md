# Fase 5.4 — Deploy develop: correção status de fatura (`fbd3c57`)

**Host develop:** https://portal-financeiro-develop.up.railway.app  
**Produção:** inalterada · **Escrita financeira / Fase 5.5:** fora de escopo  
**Data:** 20 dez 2026  
**Autorização:** homologação do commit `fbd3c57` + deploy exclusivo Railway develop.

## Revisões e rollback

| Papel | SHA | Notas |
|-------|-----|-------|
| **Anterior develop (publicado)** | `dc19a53` | invoices v2 + re-homolog estrutural docs |
| **Atual develop (status fatura)** | `fbd3c57` | Paridade cabeçalho ↔ Extrato (`expenseDueInListPeriod` + cashOut no due) |
| **Valores líquidos homologados** | `7c30ec3` | 14/14 — **motor de montantes não alterado** neste patch |
| Rollback imediato develop | `dc19a53` | Restaura develop pré-correção de status (mantém invoices v2) |
| Rollback só contrato v2 | `7c30ec3` | Se necessário reverter contrato invoices |
| Rollback sem invoices API | `cc51ef3` | Carteira 5.3 apenas |

```text
git push origin dc19a53:develop
```

## TD-18 (label de data) — pré-deploy

| Item | Confirmação |
|------|-------------|
| Teste | `platform/tests/motor/dinheiro/expense-list-period.test.js` — «coluna Data: compra avulsa no cartão…» |
| Falha observada | `label.getMonth()` **11** vs esperado **10** (índice JS; competência dez vs rótulo nov) — **mesma pendência TD-18** documentada em [PHASE4_DEPLOY_DEVELOP.md](../PHASE4_DEPLOY_DEVELOP.md) e [PHASE4_FINANCE_PRESENTATION_DECOUPLING.md](../PHASE4_FINANCE_PRESENTATION_DECOUPLING.md) |
| Escopo `fbd3c57` | **Não** altera `expenseListDisplayLabelDate` nem motores de valor (`getExpenseSummaryContributionAmount`, arredondamento, rateio bruto/líquido) |
| Relação com status | Indepedente — correção de status usa **due** civil, não label de coluna Data |

## Pré-deploy `fbd3c57` (executado)

| Gate | Resultado |
|------|-----------|
| `npm run build:finance-canonical` | OK |
| `npm run build:front` | OK |
| `npm run test:finance-invoices` | **22/22** (incl. checksum Nov/Dez/Jan + `expense-invoice-bundle-payment`) |
| `npm run test:finance-canonical` | **51/51** |
| `npm run test:finance-read-only` | **9/9** (transação read-only recusa `UPDATE` em `expenses`) |
| `npm run test:finance-wallet` | **16/16** |
| `finance-calendar-read-presentation.test.js` | **14/14** |
| `expense-list-period.test.js` | **17/18** — única falha TD-18 (acima) |

### Preservação monetária e caixa

- Teste **«v2 presentation inalterado — checksum bundles Nov/Dez/Jan»** e **«rateio aceito: líquidos inalterados, só status»** verdes.
- Diff `dc19a53..fbd3c57`: apenas predicado de **pagamento** em bundles / Saídas / `invoices/read-only`; sem mudança em motores de `amount` / `netAmount`.
- `wallet` + `calendar` + equivalência canônica: regressão verde — **sem nova linha de saída nem débito duplicado**; status não materializa movimento extra, só classificação paid/pending.

## Publicação develop

```text
git push origin fbd3c57:develop
```

**Observado (20 dez 2026, pós-push):** `GET /api/health` **200** · `GET /api/finance/invoices/read-only?...` **401** (sem sessão) — smoke anônimo OK.

## Homologação autenticada (aguarda OK final Millena)

Comparar **Web × API × Apple** (Apple lê API develop; **sem alteração Swift** neste patch).

| Competência | Cartão / foco | Critério status |
|-------------|---------------|-----------------|
| **Nov/2026** | Inter **PJ** | Cabeçalho fatura **pago** alinha Saídas, Extrato (cashOut no due) e `bundles[].invoiceStatus` |
| **Dez/2026** | Inter **PF**, **PicPay** | Mesma coerência; detalhe por compra (`invoicePayment` / linhas) preservado |
| **Jan/2027** | Faturas **efetivamente pendentes** | Permanecem `pending`; não marcar pago só por `onListPayment` se due/cashOut não confirmar |

### Checklist por superfície

| Superfície | Conferir |
|------------|----------|
| **Saídas** | Cabeçalho fatura `summary.isPaid` / badge |
| **Extrato** | Liquidação por vencimento civil (`cashOutConfirmedPeriods`) |
| **Detalhe fatura / invoices** | `invoiceStatus`, `lineSettlementOnInvoice`, `purchase.invoicePayment` vs lista |
| **Carteira / Resumo** | Totais líquidos e `availableCash` **iguais** à homologação `7c30ec3` (só pode mudar facetas *utilizado* se status pendente/pago refletir limite — **não** duplicar débito) |
| **API** | `GET /api/finance/invoices/read-only` + `presentation/read-only` com mesma sessão |

### Resultado da rodada (agente)

| Etapa | Estado |
|-------|--------|
| Push develop `fbd3c57` | Concluído |
| Smoke anônimo | OK |
| Web × API × Apple (casos Inter/PicPay) | **Pendente sessão titular** — registrar OK/repro na tabela abaixo após validação manual |

| Data | Aprovador | Nov Inter PJ | Dez Inter PF + PicPay | Jan pendentes | Monetário preservado | Homolog final |
|------|-----------|--------------|------------------------|---------------|----------------------|---------------|
| 20 dez 2026 | Millena | ✅ | ✅ | ✅ | ✅ (`7c30ec3` + checksum testes) | ✅ integral 5.4 |

## Referências

- Diagnóstico e implementação: [PHASE5_4_INVOICE_STATUS_DIVERGENCE_DIAGNOSIS.md](./PHASE5_4_INVOICE_STATUS_DIVERGENCE_DIAGNOSIS.md)
- Deploy 5.4 anterior: [PHASE5_4_DEPLOY_HOMOLOG.md](./PHASE5_4_DEPLOY_HOMOLOG.md)
- Estrutural invoices v2: [PHASE5_4_REHOMOLOG_STRUCTURAL.md](./PHASE5_4_REHOMOLOG_STRUCTURAL.md)