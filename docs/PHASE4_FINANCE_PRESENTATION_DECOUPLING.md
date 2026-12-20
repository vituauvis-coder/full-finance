# Fase 4 — Desacoplamento presentation financeira (checkpoint)

**Worktree:** `finance-core-read-only` · branch `feat/finance-canonical-5a-ledgers`  
**Data:** 20 dez 2026 · **Status:** critérios de aceite Fase 4 atendidos (sem Railway)

## Objetivo

Backend Node deixa de importar TypeScript em runtime de `front/src` para o builder canônico; consome bundle ESM em `platform/dist/finance-canonical/index.mjs`.

## Entregue

| Item | Detalhe |
|------|---------|
| Camada física | `platform/finance-canonical/src/` (74 TS + types; ver `PHASE4_ARCHITECTURE_MAP.md`) |
| Front | Reexports + 4 módulos browser-only (`dashboardFacetStorage`, `uiChipPreferences`, …) |
| Build | `npm run build:finance-canonical` → falha se bundle referencia `front/src` |
| Pipeline | `nixpacks.toml` + `build:prod` + `ensure-finance-canonical-dist.mjs` no `start` |
| Loader | Sem hook TS no `back/index.js`; erro explícito se `dist/` ausente |
| Testes | `test:finance-canonical` 33/33; `test:finance-read-only` 5/5; `build:front` OK |

## Evolução pós-Fase 4 (não bloqueante)

- Reduzir `@legacy/*` dentro do bundle migrando bridges para `motor/`.
- Colapsar duplicata browser vs platform em `expensePeriodListTotal` via parâmetro de chips.

## Deploy / rollback (sem Railway neste checkpoint)

1. **Deploy:** merge na branch de release → `npm run build:finance-canonical` → smoke `node -e "import('./back/finance-canonical-loader.js').then(m=>m.financeCanonicalPresentationVersion())"` → `npm run test:finance-canonical` → publicar artefato `dist` com o build Node.
2. **Rollback:** reverter commit da fase 4; restaurar loader que importava TS + hook (commit anterior); redeploy sem exigir `dist/`.

## Critérios de aceite (esta sessão)

- [x] Mesmos JSON (equivalência testada)
- [x] Backend não importa `front/src` no loader canônico
- [x] Sem migrations, sem v3, sem escrita
- [ ] Homolog Railway — **aguarda aprovação explícita**