# API — `GET /api/finance/notifications/read-only` v1

**Fase:** 5.7 B.3 · **Autenticação:** sessão (`requireAuth`) · **Transação:** read-only (`withReadOnlyTransaction`)

## Query

| Parâmetro | Default | Descrição |
|-----------|---------|-----------|
| `horizonDays` | `14` | Janela civil para vencimentos (1–60) |
| `includeUpcoming` | `1` | Inclui `sections.upcomingCommitments` (Home TD-29) |
| `upcomingLimit` | `4` | Máximo de compromissos (1–20) |
| `referenceAt` | — | ISO instant; **somente** com `FINANCE_ALLOW_TEST_CLOCK=1` |

## Resposta

```json
{
  "presentation": {
    "meta": {
      "version": 1,
      "timeZone": "America/Recife",
      "generatedAt": "2026-12-20T…Z",
      "horizonDays": 14,
      "upcomingLimit": 4,
      "bellCountSemantics": "…",
      "unreadPersistedCountSemantics": "…",
      "perf": { "presentationMs": 12 }
    },
    "bellCount": 3,
    "unreadPersistedCount": 1,
    "sections": {
      "persisted": [],
      "derivedAlerts": [],
      "actionRequired": [],
      "upcomingCommitments": []
    }
  },
  "readOnlyMeta": { "readOnly": true }
}
```

## Item (`NotificationFeedItem`)

| Campo | Tipo | Notas |
|-------|------|-------|
| `id` | string | Estável, prefixado (`persisted:`, `derived:`, `action:`) |
| `family` | `persisted` \| `derived` \| `action` | |
| `kind` | string | Ex.: `invoice_due`, `split_pending_incoming`, `cash_out_confirm`, `split_payer_confirmed` |
| `role` | `action_required` \| `informational` \| `commitment` | |
| `title`, `body` | string | PT-BR |
| `priority` | number | Ordenação (menor = mais urgente) |
| `createdAt` | `YYYY-MM-DD` | Civil |
| `readState` | `unread` \| `read` \| `not_applicable` | **Sem** `read` inventado em derivados |
| `splitRequestId` | string? | Rateios |
| `navigation` | object? | `{ "target": "invoice\|expense\|split\|statement\|cofrinhos\|dashboard\|calendar\|gain", "ids": {} }` |

## Contadores

- **`unreadPersistedCount`:** apenas `sections.persisted` com `readState === 'unread'` (não é o badge).
- **`bellCount` / `bandejaEligibleCount`:** persisted (não lidas) + `derivedAlerts` + `actionRequired` com `readState !== 'read'`.
- **`upcomingCommitments`:** não entra em `bellCount`.
- **`meta.legacySpendingAlerts`:** `disabled` por padrão; `FINANCE_NOTIFICATIONS_LEGACY_SPENDING=1` para legado.
- **`referenceAt`:** recusado em `NODE_ENV=production` mesmo com `FINANCE_ALLOW_TEST_CLOCK`.

## Erros

| HTTP | Causa |
|------|--------|
| 400 | Query inválida; `referenceAt` sem flag |
| 401 | Sem sessão |
| 500 | Erro de montagem |

## Implementação

- Builder: `buildFinanceNotificationsReadPresentation` (`platform/finance-canonical/.../financeNotificationsReadPresentation.ts`)
- Loader: `buildFinanceNotificationsReadPresentationFromBundle`
- Rota: `back/routes/finance-read-only.routes.js`