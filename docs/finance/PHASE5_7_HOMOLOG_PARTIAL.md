# Fase 5.7 — Homologação autenticada parcial (develop)

**Ambiente:** Railway develop · **Sem PII no repositório**

## Resultado titular (pré-correção local)

| Item | Web | API | Diagnóstico |
|------|-----|-----|-------------|
| Contador sino | 28 | 51 | Web: `readAt` ignorado; API: 24× rateio histórico como derivado ativo |
| Persistidas | — | 27 (26 unread) | Legítimas preservadas |
| Rateios históricos | — | 24 alertas | Não devem entrar na bandeja |
| Cash-out agregado | 1 | 1 | OK |
| `createdAt` cash-out | — | 21/12 vs civil 20/12 | `toISOString()` UTC |
| Upcoming TD-29 | — | 1 item jan/2027 | Motor paralelo insuficiente |

## Checkpoint local

| Repositório | Branch | SHA |
|-------------|--------|-----|
| full-finance worktree | `feat/finance-canonical-5a-ledgers` | **`1fd927b`** (develop após deploy) |
| MeuMundoApple | `main` | **`0f0587f`** (roadmap) |

## Correções locais (aguardam revisão — **sem deploy**)

1. **Web:** `HeaderNotifications` mapeia `readAt` → `read`.
2. **API:** Remove derivados `ACCEPTED`/`DECLINED`/`REJECTED`; histórico fica em persistidas ou bundle pendente apenas.
3. **Civil:** `civilDateKeyFromInstant` / `civilDateKeyFromField` em cash-out e persistidas.
4. **Upcoming:** `buildUpcomingCommitmentsFromOfficialLedger` (calendário + `calendarWalletGains` + extrato).
5. **Faturas:** `buildInvoiceDueAlerts` usa `invoices/read-only` 5.4 (`invoiceStatus` / `invoiceAmountInPeriod`) **por competência no horizonte** (`notificationsInvoiceHorizon.ts`); vencimento oficial `bundle.dates.due` (não `getBillingCycleForReference` × mês atual).
6. **Parcelas:** `buildParcelDueAlertsFromInvoicesInHorizon` — mesma varredura de competências.

## Limitações web documentadas (pós-correção)

- Avisos **computados** no header React (faturas `dueDay`, rateios agregados) ainda não consomem a API 5.7 (flag B.5 futura).
- Paridade exata do contador exige web ler `readAt` **e** eventualmente alinhar computados à API.

## Regressão local (pós-correção)

| Suíte | Pass |
|-------|------|
| `finance-notifications-*` (homolog-fixes + invoice-competence) | 30 |
| `finance-read-only.test.js` (fingerprint) | 11 |
| `test:finance-canonical` | 51 |
| `test:finance-flux` / `statement` / `wallet` / `invoices` | 28 / 23 / 16 / 22 |
| `npm run build` + `build:finance-canonical` | OK |

## Próximo gate

Re-homolog autenticada após revisão do checkpoint local → depois novo deploy develop (não automático nesta rodada).