# Fase 5.7 — Legado × React × API v1

**Objetivo:** não portar cegamente `header-notifications.js` nem perpetuar o subconjunto React.

## Matriz de decisão

| Regra | `header-notifications.js` | `useHeaderComputedNotifications` | API `notifications/read-only` v1 |
|-------|---------------------------|----------------------------------|----------------------------------|
| Fatura ≤14d | Ciclo de faturamento + total do ciclo (`creditCardInvoiceTotalForCycle`) | Aproximação por `dueDay` no mês civil | **Legado (motor)** — `getBillingCycleForReference` + `creditCardInvoiceTotalForDueDate` |
| Cofrinho pool pendente | `computePendingBalance` (pool do mês) | Ausente | **`listCofrinhoPoolPendingByMonth`** (domínio cofrinho 5.1) |
| Cofrinho vazio | Ausente | `cofrinhoBuckets.length === 0` | **React** — informativo |
| Gasto elevado / vs média | Sim (até 5 categorias) | Ausente | **Desligado** na API v1 (`legacySpendingAlerts: disabled`); opt-in `FINANCE_NOTIFICATIONS_LEGACY_SPENDING=1` |
| Cash-out a confirmar | Ausente no header legado | `listPendingCashOutForProfile` | **`buildPendingCashOutItems`** — `actionRequired` |
| Rateio incoming PENDING | Sim (`kind: split`) | Sim (agregado) | **`action:split-incoming:*`** |
| Rateio outgoing PENDING | Ausente | Sim | **`derived:split-outgoing:*`** (informativo) |
| `split_payer_confirmed` persistido | Filtro unread + kind | Via `userNotifications` no bundle | **`persisted:*`** com `readState` real |
| Outros kinds persistidos | Não tratados no legado | Listados crus no React | **Todos** do bundle com `readState` |
| Badge | `items.length` (todos os itens) | `computed` (sempre unread) + API | **`bellCount`** = unread persistidas + `not_applicable` + ações |
| Marcar lidas | PATCH só `split_payer_confirmed` ao abrir | PATCH `read-all` | **Fora do escopo** (rota existente) |

## Obsoleto / não replicado

- **`dueDay` cego** do React para faturas (ignora fechamento e total zero).
- Badge legado que marca lido **só** `split_payer_confirmed` ao abrir painel — comportamento de escrita documentado na web; API não altera leitura.
- Duplicar rateio pendente como persistido **e** action — API usa **um** id `action:split-incoming:{id}`.

## Pendências conscientes (backlog)

- Gasto elevado ainda não existe no dashboard React — mantido na API por paridade do header clássico.
- `getBillingCycle` do motor usa relógio local; API usa **`getBillingCycleForReference`** com civil Recife.