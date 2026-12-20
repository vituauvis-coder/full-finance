# Fase 5.4 — Faturas e parcelas: deploy, rollback e homologação

**Host develop:** https://portal-financeiro-develop.up.railway.app  
**Produção:** não alterada.  
**Data:** 20 dez 2026

## Revisões

| Papel | SHA | Notas |
|-------|-----|-------|
| **Valores homologados** | `7c30ec3` | Líquidos 14/14 Web × API |
| **Publicado develop** | `fbd3c57` | Status fatura ↔ Extrato — [PHASE5_4_INVOICE_STATUS_DEPLOY_HOMOLOG.md](./PHASE5_4_INVOICE_STATUS_DEPLOY_HOMOLOG.md) |
| Anterior develop | `dc19a53` | invoices v2 + docs; rollback status: `git push origin dc19a53:develop` |
| **Contrato invoices** | `db11b49` | `invoices/read-only` **v2** — [PHASE5_4_RESERVATIONS_DIAGNOSIS.md](./PHASE5_4_RESERVATIONS_DIAGNOSIS.md) |
| Rollback só contrato v2 | `7c30ec3` | invoices v1; líquidos já homologados |
| Rollback sem invoices API | `cc51ef3` | carteira 5.3 apenas |
| Carteira homologada | `cc51ef3` | gate benefício + wallet read-only |

## Pré-deploy

| Verificação | Resultado |
|-------------|-----------|
| `npm run build:finance-canonical` | OK |
| `npm run build:front` | OK |
| `npm run test:finance-invoices` | **17/17** |
| `npm run test:finance-wallet` | **16/16** |
| `npm run test:finance-canonical` | **51/51** (incl. cofrinhos presentation) |
| `finance-calendar-read-presentation.test.js` | **14/14** |
| `npm run test:finance-read-only` | **9/9** (fingerprint inclui `invoices/read-only`) |

### Cenários cobertos (motor `finance-invoices-read-presentation`)

À vista · parcelado 6× e 3× (1ª/última, arredondamento) · compra perto do fechamento · assinatura · pago/pendente por cartão · parcial via `invoicePayment` misto (sem inferir parcial só de bruto≠aberto ou rateio) · estorno na renda sem linha espúria na fatura · rateio PENDING/REJECTED/ACCEPTED FULL e INSTALLMENT · competência vazia e jan/2027 · isolamento titular · paridade bundles v2 Nov/Dez/Jan.

### Pré-deploy develop `dc19a53` (20 dez 2026, autorizado)

| Gate | Resultado |
|------|-----------|
| Build canônico + regressão (invoices 17, wallet 16, canonical 51, read-only 9, calendar 14) | **OK** |
| 14 líquidos homologados (`7c30ec3`) | `bundles[].netAmount`/`grossAmount` ≡ `presentation` v2 (teste checksum Nov/Dez/Jan + paridade dez/2026); `bucket.amount` ≡ presentation — **montantes do motor inalterados** |
| Retrocompatibilidade rotas | presentation v2, wallet v1, calendar v1, cofrinhos v2 — contratos assertados em `finance-read-only.test.js` |
| Mutação financeira | transação read-only recusa `UPDATE` em `expenses` |

## Smoke pós-deploy (sem sessão)

| Rota | Esperado |
|------|----------|
| `GET /api/health` | 200 |
| `GET /api/finance/invoices/read-only?period=month-12&civilYear=2026` | **401** |
| `GET /api/finance/wallet/read-only?...` | 401 |
| `GET /api/finance/presentation/read-only?...` | 401 |
| `GET /api/finance/calendar/read-only?...` | 401 |
| `GET /api/finance/cofrinhos/read-only` | 401 |

401 ≠ homologação financeira.

**Observado (20 dez 2026, pós `7c30ec3`):** `health` 200 · `invoices/read-only` 401 · `wallet/read-only` 401 (breve 404 na transição).

**Observado (20 dez 2026, pós `dc19a53`):** `health` **200** · `invoices/read-only` **401** · `wallet` / `presentation` / `calendar` / `cofrinhos` read-only **401** (`Não autenticado`).

## Rollback develop

Contrato v2 apenas:

```text
git push origin 7c30ec3:develop
```

Sem rota invoices:

```text
git push origin cc51ef3:develop
```

## Homologação autenticada Web × API

Checklist estruturado (sem valores pessoais em git): [PHASE5_4_HOMOLOG_WEB_API.md](./PHASE5_4_HOMOLOG_WEB_API.md).

Competências: **Nov/2026**, **Dez/2026**, **Jan/2027**.

**Apple:** **bloqueada** até OK da re-homologação estrutural — [PHASE5_4_REHOMOLOG_STRUCTURAL.md](./PHASE5_4_REHOMOLOG_STRUCTURAL.md).

**Homologação parcial (valores):** [PHASE5_4_HOMOLOG_WEB_API.md](./PHASE5_4_HOMOLOG_WEB_API.md).