# Fase 5.7 — Deploy develop + homologação Web × API

**Ambiente:** `https://portal-financeiro-develop.up.railway.app` (branch `develop`)  
**Escopo:** `GET /api/finance/notifications/read-only` v1 — **sem** Apple, escrita, produção, 5.8.

## Gates pré-deploy (revisão titular)

| # | Gate | Resultado |
|---|------|-----------|
| 1 | Dedup persistidas × action × derivados | `filterPersistedAgainstSplitActions`, `filterParcelDueAgainstInvoiceAlerts`, testes gates |
| 2 | `bellCount` = `bandejaEligibleCount` = itens elegíveis | `assertBellCountCoherent` + testes |
| 3 | `unreadPersistedCount` ≠ badge total | Documentado + teste gate |
| 4 | Gastos elevados legado | **Desligados** (`legacySpendingAlerts: disabled`); opt-in env |
| 5 | IDs estáveis entre GETs | Teste gate dupla montagem |
| 6 | `referenceAt` bloqueado em produção | `NODE_ENV=production` → 400 |
| 7 | Upcoming: cartão quitado, estorno ≠ renda, sem dup fatura×parcela | Testes + motor 5.4 |

### Regressão (local)

| Suíte | Pass |
|-------|------|
| `finance-notifications-*` + gates + homolog + invoice-competence | 30 |
| `finance-read-only.test.js` | 11 |
| `test:finance-canonical` | 51 |
| `test:finance-flux` | 28 |
| `test:finance-statement` | 23 |
| `test:finance-wallet` | 16 |
| `test:finance-invoices` | 22 |
| calendar presentation | 14 |
| `npm run build` + `build:finance-canonical` | OK |

## Checkpoint / rollback

| Papel | SHA | Notas |
|-------|-----|--------|
| **Pré-5.7 notifications** | `bbcb355` | Primeira API v1 |
| **Deploy develop 5.7 (gates)** | **`c961353`** | Publicado 21 dez 2026 · dedup + spending off |
| **Homolog parcial (correções)** | **`b46b2e6`** | Sino, civil, upcoming, faturas 5.4, web `readAt` |
| **Deploy develop 5.7 (pós-homolog)** | **`96931a0`** | API homologada titular |
| **B.5 web (develop)** | **`6fed8ac`** | Header canônico + cache |
| **Rollback B.5 (só API)** | **`96931a0`** | `git push origin 96931a0:develop` |
| **Rollback imediato (pré-fix homolog)** | **`c961353`** | `git push origin c961353:develop` |
| **Rollback imediato** | `27de512` | Pré-notifications |

### Smoke develop (21 dez 2026, sem cookie)

| Rota | HTTP | TTFB ~ |
|------|------|--------|
| `/api/health` | 200 | ~2s |
| `/api/finance/notifications/read-only` | **401** | ~350–700ms (pós-deploy) |
| Demais `finance/*` read-only | 401 | ~280–700ms |

## Smoke pós-deploy (sem sessão)

```bash
BASE=https://portal-financeiro-develop.up.railway.app

for path in \
  /api/health \
  /api/finance/notifications/read-only \
  /api/finance/flux/read-only \
  /api/finance/calendar/read-only \
  /api/finance/presentation/read-only \
  /api/finance/wallet/read-only \
  /api/finance/invoices/read-only \
  /api/finance/cofrinhos/read-only \
  /api/data/core/read-only
do
  curl -s -o /dev/null -w "%{http_code} $path\n" "$BASE$path"
done
# → 401 nas rotas financeiras sem cookie; health 200
```

Latência (sem PII): Railway logs `notifications-read-only-timing` — anotar `bundleDbMs`, `presentationMs`, `payloadBytes` na homolog titular.

## Homolog autenticada Web × API (titular)

**21 dez 2026 — homolog parcial** (`c961353`): ver [PHASE5_7_HOMOLOG_PARTIAL.md](./PHASE5_7_HOMOLOG_PARTIAL.md). **Deploy `96931a0`:** smoke sem cookie health 200 / notifications 401 · re-homolog autenticada titular.

Preencher na re-homolog:

| Item | Web (sino / Home) | API `notifications/read-only` | OK? |
|------|-------------------|-------------------------------|-----|
| `bellCount` / `bandejaEligibleCount` | Badge header | Campo JSON | |
| Persistidas `split_payer_confirmed` | Lista | `sections.persisted` + `readState` | |
| Rateio PENDING incoming | Aviso + extrato | `actionRequired` `split_pending_incoming` | |
| Rateio outgoing aguardando | Computed web | `derived` `split_pending_outgoing` | |
| Fatura ≤14d | Computed (dueDay) / legado ciclo | `invoice_due` — **divergência web React esperada** | |
| Cash-out confirmar | Computed | `action` `cash_out_confirm` | |
| Próximos Home (4) | Lista parcial | `upcomingCommitments` | |
| Sem dup split legado DB + bundle | — | sem `split_request` persistido com action | |
| `unreadPersistedCount` | ≠ badge se há ações | só persistidas unread | |

**Limitações web conhecidas (não bloqueiam API):**

- React header usa `dueDay` simples; API usa ciclo de faturamento (paridade legado).
- React não mostra gastos elevados; API mantém **desligado** até produto.
- ~~Web ainda monta avisos no cliente até B.5~~ **B.5 ativo** (`6fed8ac`): header só API — revalidar `bellCount` autenticado pós-deploy.

## Próximo gate

Homolog titular aprovada → **então** Fase Apple A.x (bloqueada até lá).