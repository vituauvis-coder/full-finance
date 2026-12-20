# Fase 5.4 — Faturas e parcelas: deploy, rollback e homologação

**Host develop:** https://portal-financeiro-develop.up.railway.app  
**Produção:** não alterada.  
**Data:** 20 dez 2026

## Revisões

| Papel | SHA | Notas |
|-------|-----|-------|
| **Valores homologados** | `7c30ec3` | Líquidos 14/14 Web × API |
| **Publicado (contrato)** | *(checkpoint v2)* | `invoices/read-only` v2 — ressalvas [PHASE5_4_RESERVATIONS_DIAGNOSIS.md](./PHASE5_4_RESERVATIONS_DIAGNOSIS.md) |
| Rollback imediato | `cc51ef3` | develop anterior (carteira 5.3 sem invoices API) |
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

**Observado (20 dez 2026, pós-deploy):** `health` 200 · `invoices/read-only` 401 · `wallet/read-only` 401 (após breve 404 na transição de revisão).

## Rollback develop

```text
git push origin cc51ef3:develop
```

## Homologação autenticada Web × API

Checklist estruturado (sem valores pessoais em git): [PHASE5_4_HOMOLOG_WEB_API.md](./PHASE5_4_HOMOLOG_WEB_API.md).

Competências: **Nov/2026**, **Dez/2026**, **Jan/2027**.

**Apple:** valores aprovados em `7c30ec3`; integração liberada após deploy develop com **v2** e revalidação estrutural (sem mudar presentation v2).

**Homologação parcial:** [PHASE5_4_HOMOLOG_WEB_API.md](./PHASE5_4_HOMOLOG_WEB_API.md).