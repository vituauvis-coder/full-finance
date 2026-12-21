# Fase 5.7 — Entrega backend local (B.1–B.3)

**Data:** 20–21 dez 2026 · **Deploy develop:** `c961353` (+ doc `f860ac9`) — [homolog](./PHASE5_7_DEPLOY_HOMOLOG.md)

## Escopo entregue

| Step | Status |
|------|--------|
| B.1 | `buildFinanceNotificationsReadPresentation` + derivação legado/React documentada |
| B.2 | Testes unitários + integração read-only |
| B.3 | Rota `GET /api/finance/notifications/read-only` v1 |
| B.4 contrato | [PHASE5_7_NOTIFICATIONS_API.md](./PHASE5_7_NOTIFICATIONS_API.md) |
| Comparação fontes | [PHASE5_7_LEGACY_VS_REACT.md](./PHASE5_7_LEGACY_VS_REACT.md) |
| B.5 web | `HeaderNotifications` → API canônica — [homolog final](./PHASE5_7_HOMOLOG_FINAL.md) |

## Testes executados

```bash
node --test platform/tests/motor/dinheiro/finance-notifications-read-presentation.test.js
node --test platform/tests/back/finance-read-only.test.js
```

| Suíte | Resultado |
|-------|-----------|
| Notifications unit | 8/8 |
| Finance read-only (regressão 5.x) | 11/11 |

Cobertura: isolamento user, dedup ids, splits PENDING/ACCEPTED, bellCount, ano civil, quitados excluídos, fingerprint DB, flux/calendar/invoices regressão.

## Benchmark (local, Node 24)

Dataset sintético: 5 cartões, 400 despesas, 50 ganhos.

| Métrica | Valor |
|---------|-------|
| Média `buildFinanceNotificationsReadPresentation` | ~**100 ms** (inclui `invoices/read` interno) |
| Payload JSON típico | ~32 KB (cenário denso) |
| Rota integrada (seed PG) | bundle + presentation ≪ 50 ms |

**Backlog perf:** cache intra-request do bloco `invoices` compartilhado com outras rotas; opcional `includeParcelDue=0` para leituras só do sino.

Variáveis de timing: `FINANCE_NOTIFICATIONS_TIMING=1` (log `notifications-read-only-timing`).

## Plano de deploy (quando autorizado)

1. Merge worktree → `develop` no repo `full-finance`.
2. `npm run build:finance-canonical` no pipeline (já obrigatório para outras rotas RO).
3. Railway **develop** apenas — **sem** produção até homolog autenticada.
4. Smoke: `GET /api/finance/notifications/read-only` com sessão titular; comparar `bellCount` com web.

## Rollback

- Reverter commit da rota + dist canônico; rotas anteriores (5.1–5.6) independentes.
- SHA anterior registrado no commit de entrega.

## Homologação autenticada (pré-5.8)

1. Usuário amostra: conferir `sections` vs sino web.
2. Marcar persistidas lidas na web → `unreadPersistedCount` e `bellCount` descem; derivados inalterados.
3. Aceitar/recusar rateio na web → item some de `actionRequired` (read-only reflete no próximo GET).
4. TD-29: comparar `upcomingCommitments` com Home após integração Apple (fase A).

## Checkpoint Git

Commit local na worktree `finance-core-read-only` — ver `git log -1` após entrega.