# Fase 4 — mapa arquitetural antes / depois

## Antes (`1f6de70`)

```mermaid
flowchart LR
    subgraph back [back/]
        Loader[finance-canonical-loader.js]
        Routes[finance-read-only.routes.js]
    end
    subgraph front [front/src]
        FC[financeCanonicalPresentation.ts]
        DOM[domain + lib ~70 TS]
    end
    subgraph runtime [Runtime produção]
        Hook[front-ts-resolve-hook.mjs]
        Strip[--experimental-strip-types]
    end
    Loader -->|import dist| Dist[platform/dist — esbuild de front/src]
    Dist -.->|bundle puxava| front
    Routes --> Loader
    start --> Hook
    Hook --> back
```

- Builder homologado **fisicamente** em `front/src`.
- `esbuild` empacotava a partir de reexports que apontavam para `front/`.
- `run-with-pg-tools` injetava hook TS em **todo** `back/index.js`.

## Depois (checkpoint Fase 4 completa)

```mermaid
flowchart LR
    subgraph platform [platform/finance-canonical]
        Src[src/ — 74 TS puros + types]
        Entry[index.ts]
        Build[npm run build:finance-canonical]
        Dist[dist/index.mjs]
    end
    subgraph front [front/src]
        Stub[reexports + 4 módulos browser-only]
    end
    subgraph shared [Já compartilhado]
        Motor[motor/*]
        Legacy[legacy-web via @legacy]
    end
    Entry --> Src
    Build --> Dist
    Stub -->|UI apenas| Src
    Src --> Motor
    Src --> Legacy
    Loader[back/finance-canonical-loader.js] --> Dist
    Routes[finance-read-only.routes.js] --> Loader
```

## Classificação (DEPENDENCY_MAP)

| Classe | Onde ficou | Exemplos |
|--------|------------|----------|
| **Builders canônicos** | `platform/.../presentation/` | `financeCanonicalPresentation`, `financeCanonicalLedger` |
| **Seletores financeiros** | `platform/.../dashboard|dinheiro/domain/` | `dashboardMetrics`, `expenseSummaryStats` |
| **Utilitários puros** | `platform/.../lib/` | `filterExpensesInPeriod`, `period.ts` |
| **Motores** | `motor/` (inalterado) | `expense-list-period`, `split-net` |
| **Legado bridge** | `legacy-web/` (alias bundle) | `cash-balance.js` |
| **Browser-only** | `front/src` (não no bundle Node) | `dashboardFacetStorage` (localStorage), `uiChipPreferences`, `walletMonthFlowSaldo`*, `expensePeriodListTotal`* |

\* Web mantém versão com chips/localStorage; platform usa defaults para paridade canônica homologada.

## Dependências eliminadas no runtime back

| Removido | Substituído por |
|----------|-----------------|
| Import TS de `front/src` no loader | `platform/dist/finance-canonical/index.mjs` |
| Hook TS em `back/index.js` (default) | `MEU_MUNDO_FRONT_TS_HOOK=1` só dev/testes legados |
| `localStorage` no caminho canônico | `dashboardFacetDefaults` + `expenseListPaymentStatus` padrão |

## Remanescentes justificados

| Dependência | Motivo |
|-------------|--------|
| `@motor/*` | Fonte única de regras — sem duplicar motor |
| `@legacy/*` | Bridge histórico ainda usado por seletores homologados; migração para `motor/` é evolução pós-Fase 4 |
| Reexports `front/src` | Preservar imports Vite/React sem mover UI |
| 4 arquivos browser-only no front | Chips/facetas persistidas — fora do contrato API v2 |